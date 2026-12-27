import { useState } from 'react';
import { SCHOOL_COLORS, DAMAGE_TYPE_STYLES } from '../constants/index.js';
import { computeSpellAction, parseSpellAreaOfEffect, parseSpellRangeFt, normalizeSaveAbilityKey, parseSpellTargeting } from '../utils/spellMath.js';
import { rollDice } from '../utils/dice.js';
import { useDistanceUnit, formatDistances } from '../utils/distanceUnits.js';
import Bg3HotbarIcon from './vtt/Bg3HotbarIcon.jsx';

const LEVEL_LABELS = ['Truco', 'Nv.1', 'Nv.2', 'Nv.3', 'Nv.4', 'Nv.5', 'Nv.6', 'Nv.7', 'Nv.8', 'Nv.9'];

export default function SpellCard({
  spellName,
  spellData,
  creature = null,
  onRemove,
  defaultOpen = false,
  onCast = null,
  castLabel = 'Conjurar',
  castOptions = null, // optional [{ key, label, slotLevel, current, restType }] for upcasting
  slotsAvailable = null,
  restType = 'long',
  onAddAsAttack = null,
  attackAlreadyAdded = false,
  onEditCustom = null,
  onCreateMissing = null,
  onTogglePrepare = null,
  isPrepared = false,
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [distanceUnit] = useDistanceUnit();
  const [selectedSlotKey, setSelectedSlotKey] = useState(() => {
    if (!Array.isArray(castOptions) || castOptions.length === 0) return '';
    const firstAvail = castOptions.find(o => o.current > 0);
    return (firstAvail || castOptions[0]).key;
  });

  const schoolStyle = SCHOOL_COLORS[spellData?.school] || { color: '#6b4c2a', icon: 'ph-magic-wand' };
  const levelLabel  = spellData ? LEVEL_LABELS[spellData.level] ?? `Nv.${spellData.level}` : '?';

  if (!spellData) {
    return (
      <div className="flex items-center gap-2 bg-[#faf4e8]/80 rounded p-2 border border-[#8b6914]/25 border-dashed">
        <i className="ph-bold ph-warning text-[#8b6914] text-base ml-1"></i>
        <span className="flex-1 text-xs text-[#6b4c2a] italic">{spellName} — conjuro no encontrado</span>
        {onCreateMissing && (
          <button
            type="button"
            onClick={() => onCreateMissing(spellName)}
            className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#4a1c6b]/15 hover:bg-[#4a1c6b]/25 text-[#4a1c6b] border border-[#4a1c6b]/35 transition-colors"
          >
            + Crear
          </button>
        )}
        {onRemove && (
          <button type="button" onClick={onRemove} className="text-[#6b4c2a] hover:text-[#7a1c1c] p-1 transition-colors" title="Quitar hechizo">
            <i className="ph-bold ph-x text-xs"></i>
          </button>
        )}
      </div>
    );
  }

  const hasMultiOptions = Array.isArray(castOptions) && castOptions.length > 1;
  const activeOpt = Array.isArray(castOptions) && castOptions.length > 0
    ? (castOptions.find(o => o.key === selectedSlotKey) || castOptions[0])
    : null;
  const activeCastLevel = activeOpt?.slotLevel ?? (spellData.level ?? 0);
  const targeting = parseSpellTargeting(spellName, spellData, creature, activeCastLevel);
  const action = targeting.action;
  const dmgStyle = action.damageType ? DAMAGE_TYPE_STYLES[action.damageType] : null;
  const hasCombatBar = action.isAttack || action.isSave || action.area || action.hasRoll;
  const effectiveSlots = activeOpt ? activeOpt.current : slotsAvailable;
  const effectiveRest = activeOpt ? activeOpt.restType : restType;
  const hasSlotToCast = onCast === null || (effectiveSlots != null ? effectiveSlots > 0 : true);
  const parsedArea = targeting.parsedArea;

  const handleUnifiedCast = (e) => {
    if (e) e.stopPropagation();
    if (!hasSlotToCast) return;

    const commitCast = () => {
      if (onCast !== null) {
        onCast(activeOpt?.key);
      }
      if (spellData.concentration && creature?.id) {
        window.dispatchEvent(new CustomEvent('dnd-set-concentration', {
          detail: { creatureId: creature.id, spellName: spellData.name || spellName },
        }));
      }
      if (creature?.id) {
        const ct = String(spellData.castingTime || spellData.casting_time || '')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        const ecoKind = /adicional|bonus|bono/.test(ct)
          ? 'bonus'
          : /reaccion|reaction/.test(ct)
            ? 'reaction'
            : 'action';
        window.dispatchEvent(new CustomEvent('dnd-spend-turn-economy', {
          detail: { creatureId: creature.id, kind: ecoKind },
        }));
      }
    };

    // 1. Area of Effect spells → aim AoE template on VTT map (slot spent on confirm)
    if (parsedArea) {
      const detail = {
        casterId: creature?.id || null,
        spellName: spellData.name || spellName,
        spellLevel: activeCastLevel,
        areaKind: parsedArea.kind,
        sizeFt: parsedArea.sizeFt,
        areaLabel: action.area,
        rangeFt: parseSpellRangeFt(spellData.range),
        rangeLabel: spellData.range || '',
        saveAbility: action.isSave ? normalizeSaveAbilityKey(action.saveStat) : 'none',
        dc: Number(action.profile?.spellDC) || 14,
        dice: action.rollNotation || '',
        damageType: action.damageType || '',
        onConfirmCast: commitCast,
        handled: false,
      };
      window.dispatchEvent(new CustomEvent('dnd-cast-spell-aoe', { detail }));
      if (detail.handled) return;
    }

    // 2. Targeted spells (single, multi-projectile, multi-creature, self) → pick target(s) on VTT map (slot spent on confirm)
    const targetDetail = {
      casterId: creature?.id || null,
      casterName: creature?.name || '',
      spellName: spellData.name || spellName,
      spellLevel: activeCastLevel,
      mode: targeting.mode,
      maxTargets: targeting.maxTargets,
      repeatable: targeting.repeatable,
      autoHit: targeting.autoHit,
      ignoreWalls: targeting.ignoreWalls,
      isHealing: targeting.isHealing,
      isAttack: targeting.isAttack,
      isSave: targeting.isSave,
      isBuff: targeting.isBuff,
      attackBonus: Number(action.profile?.spellAtk) || 0,
      saveAbility: action.isSave ? normalizeSaveAbilityKey(action.saveStat) : 'none',
      dc: Number(action.profile?.spellDC) || 14,
      perHitDice: targeting.perHitDice || '',
      damageType: targeting.damageType || '',
      projectileLabel: targeting.projectileLabel || 'rayo',
      rangeFt: targeting.rangeFt,
      rangeLabel: spellData.range || '',
      scaledNote: action.scaledNote || '',
      onConfirmCast: commitCast,
      handled: false,
    };
    window.dispatchEvent(new CustomEvent('dnd-cast-spell-target', { detail: targetDetail }));
    if (targetDetail.handled) return;

    // 3. Fallback outside VTT: spend slot + set concentration + roll in 3D DiceTray if applicable
    commitCast();
    if (action.isAttack && action.attackNotation) {
      rollDice(action.attackNotation, `Ataque de conjuro — ${spellName}`);
    } else if (action.hasRoll && action.rollNotation) {
      rollDice(
        action.rollNotation,
        `${action.isHealing ? 'Curación' : 'Daño'} — ${spellName}${action.scaledNote ? ` (${action.scaledNote})` : ''}`,
        null,
        action.damageComponents && action.damageComponents.length > 0 ? action.damageComponents : null
      );
    }
  };

  return (
    <div className="bg-[#faf4e8]/85 rounded border border-[#8b6914]/30 overflow-hidden">
      {/* Collapsed header */}
      <div className="flex items-center gap-1.5 p-2">
        <button
          type="button"
          onClick={() => setOpen(o => !o)}
          className="flex-1 flex items-center gap-1.5 text-left min-w-0"
        >
          <Bg3HotbarIcon
            kind="spell"
            spellName={spellName}
            damageType={action.damageType || spellData.damageType || ''}
            school={spellData.school || ''}
            description={spellData.description || ''}
            size="card"
          />
          <span className="flex-1 min-w-0 text-xs font-bold text-[#2c1a0e] truncate">{spellName}</span>
          {spellData.isCustom && (
            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#1a5c2a]/15 text-[#1a5c2a] border border-[#1a5c2a]/35 flex-shrink-0">
              Propio
            </span>
          )}
          {spellData.concentration && (
            <span
              className="text-[9px] font-black px-1 py-0.5 rounded bg-[#8b6914]/18 text-[#7a4a00] border border-[#8b6914]/45 flex-shrink-0 leading-none"
              title="Requiere Concentración"
            >
              C
            </span>
          )}
          {spellData.ritual && (
            <span
              className="text-[9px] font-black px-1 py-0.5 rounded bg-[#1a3a6b]/15 text-[#1a3a6b] border border-[#1a3a6b]/40 flex-shrink-0 leading-none"
              title="Puede lanzarse como Ritual"
            >
              R
            </span>
          )}
          <span
            className="text-[9px] font-bold px-1.5 py-0.5 rounded border flex-shrink-0"
            style={{ color: schoolStyle.color, borderColor: `${schoolStyle.color}50`, backgroundColor: `${schoolStyle.color}18` }}
          >
            {levelLabel}
          </span>
          <span className="text-[9px] flex-shrink-0 hidden sm:inline" style={{ color: schoolStyle.color }}>{spellData.school}</span>
          <i className={`ph-bold ${open ? 'ph-caret-up' : 'ph-caret-down'} text-[#6b4c2a] text-xs flex-shrink-0`}></i>
        </button>

        {/* Unified "Castear" button right next to the spell name */}
        <button
          type="button"
          disabled={!hasSlotToCast}
          onClick={handleUnifiedCast}
          title={
            !hasSlotToCast
              ? `Sin espacios disponibles — necesitas un descanso ${effectiveRest === 'short' ? 'corto' : 'largo'}`
              : parsedArea
                ? `Castear ${spellName}: traza ${formatDistances(action.area, distanceUnit)} en el mapa y gasta espacio al confirmar`
                : `Castear ${spellName}${onCast !== null ? ' (gasta espacio de conjuro)' : ''}`
          }
          className={`px-2 py-1 rounded-md text-[10px] font-extrabold border transition-colors inline-flex items-center gap-1 flex-shrink-0 ${
            hasSlotToCast
              ? 'bg-[#4a1c6b] hover:bg-[#5e2687] text-[#f2e0b6] border-[#c084fc]/50 shadow-sm'
              : 'bg-[#e8d4a8]/60 text-[#a08060] border-[#8b6914]/25 cursor-not-allowed opacity-60'
          }`}
        >
          <i className="ph-bold ph-sparkle text-[10px]"></i>
          <span>Castear</span>
        </button>
        {spellData.isCustom && onEditCustom && (
          <button
            type="button"
            onClick={() => onEditCustom(spellName, spellData)}
            className="text-[#6b4c2a] hover:text-[#4a1c6b] p-1 transition-colors flex-shrink-0"
            title="Editar conjuro propio"
          >
            <i className="ph-bold ph-pencil-simple text-xs"></i>
          </button>
        )}
        {onRemove && (
          <button type="button" onClick={onRemove} className="text-[#6b4c2a] hover:text-[#7a1c1c] p-1 transition-colors flex-shrink-0" title="Quitar hechizo">
            <i className="ph-bold ph-x text-xs"></i>
          </button>
        )}
      </div>

      {/* Expanded details */}
      {open && (
        <div className="border-t border-[#8b6914]/25 p-3 space-y-3 animate-in fade-in duration-150 bg-[#faf4e8]/60">
          {/* Attribute grid */}
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[10px]">
            {[
              { label: 'Tiempo de lanzamiento', value: spellData.castingTime },
              { label: 'Alcance',               value: formatDistances(spellData.range, distanceUnit) },
              { label: 'Duración',              value: spellData.concentration && !/concentraci/i.test(spellData.duration || '') ? `Concentración, ${spellData.duration}` : spellData.duration },
              { label: 'Componentes',           value: spellData.components  },
            ].map(({ label, value }) => value && (
              <div key={label} className="flex flex-col gap-0.5">
                <span className="uppercase font-bold text-[#8b6914] tracking-wider">{label}</span>
                <span className="text-[#2c1a0e]">{value}</span>
              </div>
            ))}
          </div>

          {/* Direct-roll Combat Bar (Attack / Save DC / Area / Scaled Damage or Healing) */}
          {hasCombatBar && (
            <div className="flex items-stretch gap-1.5 flex-wrap">
              {action.isAttack && (
                <button
                  type="button"
                  disabled={!action.attackNotation}
                  onClick={() => {
                    if (!action.attackNotation) return;
                    rollDice(action.attackNotation, `Ataque de conjuro — ${spellName}`);
                  }}
                  title={
                    action.attackNotation
                      ? `Clic para tirar ataque (${action.attackNotation})${action.profile.atkBreakdown ? ` · ${action.profile.atkBreakdown}` : ''}`
                      : 'Configura la característica de lanzamiento en Magia'
                  }
                  className={`min-w-[4.4rem] px-2.5 py-1.5 rounded-lg border text-center flex flex-col items-center justify-center leading-none transition-all ${
                    action.attackNotation
                      ? 'bg-[#1a3a6b]/12 hover:bg-[#1a3a6b]/22 border-[#1a3a6b]/40 text-[#1a3a6b] active:scale-95 cursor-pointer'
                      : 'bg-[#e8d4a8]/55 border-[#8b6914]/30 text-[#8a6d50] cursor-default'
                  }`}
                >
                  <span className="text-sm font-mono font-black">
                    {action.profile.spellAtkDisplay || 'Atq'}
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-[8px] font-bold uppercase tracking-tight mt-0.5 opacity-85">
                    <i className="ph-bold ph-crosshair text-[8px]"></i>
                    {action.profile.abilityLabel || 'ATQ'}
                  </span>
                </button>
              )}

              {action.isSave && (
                <div
                  title={action.profile.dcBreakdown ? `Salvación: ${action.profile.dcBreakdown}` : `Tirada de salvación de ${action.saveStat}`}
                  className="px-2.5 py-1.5 rounded-lg border border-[#4a1c6b]/35 bg-[#4a1c6b]/10 text-[#4a1c6b] flex flex-col items-center justify-center leading-none"
                >
                  <span className="text-xs font-mono font-black">{action.saveDisplay}</span>
                  <span className="inline-flex items-center gap-0.5 text-[8px] font-bold uppercase tracking-tight mt-0.5 opacity-80">
                    <i className="ph-bold ph-shield-warning text-[8px]"></i>
                    Salvación
                  </span>
                </div>
              )}

              {action.hasRoll && (
                <div
                  title={`${action.isHealing ? 'Curación' : 'Daño'}: ${action.formulaDisplay}`}
                  className={`flex-1 min-w-[7.5rem] px-2.5 py-1.5 rounded-lg border text-left flex flex-col justify-center leading-tight ${
                    action.isHealing
                      ? 'bg-[#1a5c2a]/10 border-[#1a5c2a]/30 text-[#1a5c2a]'
                      : 'bg-[#7a1c1c]/8 border-[#7a1c1c]/30 text-[#7a1c1c]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5 text-xs font-mono font-black">
                    <i
                      className={`ph-bold ${action.isHealing ? 'ph-heart' : (dmgStyle?.icon || 'ph-fire')} text-xs`}
                      style={!action.isHealing && dmgStyle ? { color: dmgStyle.color } : undefined}
                    ></i>
                    <span>{action.formulaDisplay}</span>
                  </span>
                  <span className="text-[8px] font-bold uppercase tracking-tight opacity-75 mt-0.5">
                    {action.isHealing ? 'Curación' : 'Daño'}
                    {action.scaledNote ? ` · ${action.scaledNote}` : ''}
                  </span>
                </div>
              )}

              {action.area && (
                <div
                  className="px-2.5 py-1.5 rounded-lg border border-[#1a5c8b]/30 bg-[#1a5c8b]/8 text-[#1a5c8b] flex flex-col items-center justify-center leading-none"
                  title={`Área de efecto: ${formatDistances(action.area, distanceUnit)}`}
                >
                  <span className="text-[11px] font-bold whitespace-nowrap">{formatDistances(action.area, distanceUnit)}</span>
                  <span className="inline-flex items-center gap-0.5 text-[8px] font-bold uppercase tracking-tight mt-0.5 opacity-80">
                    <i className="ph-bold ph-circles-three text-[8px]"></i>
                    Área
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Description */}
          <p className="text-[10px] text-[#2c1a0e] leading-relaxed whitespace-pre-line">
            {formatDistances(spellData.description, distanceUnit)}
          </p>

          {/* Higher levels */}
          {spellData.higherLevels && (
            <div className="bg-[#e8d4a8]/50 border border-[#8b6914]/25 rounded p-2">
              <span className="text-[9px] uppercase font-bold text-[#8b6914] tracking-wider">En niveles superiores: </span>
              <span className="text-[10px] text-[#2c1a0e]">
                {formatDistances(spellData.higherLevels, distanceUnit)}
              </span>
            </div>
          )}

          {/* Action row: upcasting slot selector + prepare/unprepare + add as attack */}
          {(hasMultiOptions || (onCast !== null && effectiveSlots <= 0) || onAddAsAttack || onTogglePrepare) && (
            <div className="flex items-center gap-2 flex-wrap pt-1 border-t border-[#8b6914]/20">
              {onCast !== null && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  {hasMultiOptions && (
                    <select
                      value={activeOpt?.key || ''}
                      onChange={e => setSelectedSlotKey(e.target.value)}
                      title="Elegir nivel de espacio de conjuro (lanzamiento a nivel superior)"
                      className="bg-[#faf4e8] border border-[#4a1c6b]/35 rounded px-1.5 py-1 text-[10px] font-bold text-[#4a1c6b] focus:outline-none focus:border-[#4a1c6b]"
                    >
                      {castOptions.map(opt => (
                        <option key={opt.key} value={opt.key}>
                          {opt.label} ({opt.current})
                        </option>
                      ))}
                    </select>
                  )}
                  {effectiveSlots <= 0 && (
                    <span className="inline-flex items-center gap-1 text-[10px] text-[#a08060] italic">
                      <i className="ph-bold ph-moon-stars text-xs"></i>
                      Sin espacios — necesitas un descanso {effectiveRest === 'short' ? 'corto' : 'largo'}
                    </span>
                  )}
                </div>
              )}
              {onTogglePrepare && (
                <button
                  type="button"
                  onClick={e => onTogglePrepare(e)}
                  className={`flex items-center gap-1.5 rounded px-3 py-1 text-[10px] font-bold border transition-colors ${
                    isPrepared
                      ? 'bg-[#1a5c2a]/12 hover:bg-[#7a1c1c]/15 text-[#1a5c2a] hover:text-[#7a1c1c] border-[#1a5c2a]/35 hover:border-[#7a1c1c]/35'
                      : 'bg-[#4a1c6b] hover:bg-[#5e2687] text-[#f2e0b6] border-[#4a1c6b]'
                  }`}
                >
                  <i className={`ph-bold ${isPrepared ? 'ph-check-circle' : 'ph-plus-circle'} text-xs`}></i>
                  {isPrepared ? 'Preparado (quitar)' : 'Preparar conjuro'}
                </button>
              )}
              {onAddAsAttack && spellData.attack && (
                attackAlreadyAdded ? (
                  <span className="inline-flex items-center gap-1.5 text-[10px] text-[#6b35a8] italic">
                    <i className="ph-bold ph-check-circle text-xs"></i>
                    Ya añadido a combate
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={onAddAsAttack}
                    className="flex items-center gap-1.5 bg-[#7a1c1c]/10 hover:bg-[#7a1c1c]/25 text-[#7a1c1c] border border-[#7a1c1c]/35 rounded px-3 py-1 text-[10px] font-bold transition-colors"
                  >
                    <i className="ph-bold ph-sword text-xs"></i>
                    Añadir como ataque
                    <span className="opacity-60">({spellData.attack})</span>
                  </button>
                )
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

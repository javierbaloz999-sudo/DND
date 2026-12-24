import { useState } from 'react';
import { CONDITIONS } from '../../constants/index.js';

const DAMAGE_TYPES = [
  'Perforante', 'Cortante', 'Contundente', 'Fuego', 'Frío',
  'Veneno', 'Ácido', 'Relámpago', 'Trueno', 'Psíquico',
  'Necrótico', 'Radiante', 'Fuerza',
];

const EFFECT_TYPES = [
  { id: 'narrative',  label: 'Texto / Reacción', icon: 'ph-chat-circle-text' },
  { id: 'clue',       label: 'Pista',            icon: 'ph-scroll' },
  { id: 'item',       label: 'Objeto',           icon: 'ph-gift' },
  { id: 'reveal_vtt', label: 'Revelar en VTT',   icon: 'ph-eye' },
  { id: 'damage',     label: 'Daño',             icon: 'ph-flame' },
  { id: 'condition',  label: 'Condición',        icon: 'ph-heartbeat' },
  { id: 'creature',   label: 'Criatura en mapa', icon: 'ph-skull' },
];

export function formatEffectSummary(ef) {
  if (!ef) return '';
  if (ef.type === 'reveal_vtt') {
    const who = ef.audience === 'all' ? 'Todos' : 'Quien tiró';
    return `Revelar en VTT: ${ef.targetLabel || 'Elemento'} (${who})`;
  }
  if (ef.type === 'damage') {
    const halfTxt = ef.half ? ' (mitad)' : '';
    return `Daño: ${ef.formula || '1d6'}${ef.damageType ? ` ${ef.damageType}` : ''}${halfTxt}`;
  }
  if (ef.type === 'condition') {
    return `Condición: ${ef.condition || 'Envenenado'}`;
  }
  if (ef.type === 'clue') {
    const dest = ef.delivery === 'inventory' ? 'Inventario' : ef.delivery === 'chat_public' ? 'Chat público' : 'Privado';
    return `Pista: ${ef.resourceTitle || 'Pista'} (${dest})`;
  }
  if (ef.type === 'item') {
    return `Objeto: ${ef.resourceTitle || 'Objeto'}`;
  }
  if (ef.type === 'creature') {
    return `Colocar en mapa: ${ef.creatureName || 'Criatura'}`;
  }
  const vis = ef.visibility === 'public' ? 'Público' : ef.visibility === 'dm_only' ? 'Solo DM' : 'Privado';
  return `${vis}: ${(ef.text || '').slice(0, 60)}${(ef.text || '').length > 60 ? '...' : ''}`;
}

function BranchEditor({
  branchKey,
  title,
  accentCls,
  effects = [],
  descriptions = [],
  items = [],
  hazards = [],
  containers = [],
  check = null,
  creatures = [],
  onChangeBranch,
}) {
  const [addingType, setAddingType] = useState(null);
  const [formula, setFormula] = useState('2d6');
  const [damageType, setDamageType] = useState('Perforante');
  const [halfDmg, setHalfDmg] = useState(branchKey === 'onSuccess');
  const [condition, setCondition] = useState('Envenenado');
  const [resourceId, setResourceId] = useState('');
  const [clueDelivery, setClueDelivery] = useState('chat_private');
  const [narrativeText, setNarrativeText] = useState('');
  const [narrativeVis, setNarrativeVis] = useState(branchKey === 'onSuccess' ? 'private' : 'public');
  const [creatureId, setCreatureId] = useState('');
  const [revealKey, setRevealKey] = useState('');
  const [revealAudience, setRevealAudience] = useState('roller');

  const revealOptions = [
    ...(hazards || []).map(h => ({ key: `hazard:${h.id}`, targetKind: 'hazard', targetId: h.id, targetLabel: h.title || 'Peligro / Trampa', group: 'Peligros / Trampas' })),
    ...(items || []).map(i => ({ key: `resource:${i.id}`, targetKind: 'resource', targetId: i.id, targetLabel: i.title || 'Objeto', group: 'Objetos / Tesoros' })),
    ...(containers || []).map(c => ({ key: `container:${c.id}`, targetKind: 'container', targetId: c.id, targetLabel: c.title || 'Contenedor', group: 'Contenedores de la escena' })),
    ...(descriptions || []).map(d => ({ key: `resource:${d.id}`, targetKind: 'resource', targetId: d.id, targetLabel: d.title || 'Pista', group: 'Pistas / Descripciones' })),
    ...(check?.id ? [{ key: `self_zone:${check.id}`, targetKind: 'self_zone', targetId: check.id, targetLabel: `Zona de ${check.skill || 'Prueba'}`, group: 'Zona de esta prueba' }] : []),
  ];

  const startAdd = (typeId) => {
    setAddingType(typeId);
    if (typeId === 'clue') setResourceId(descriptions[0]?.id || '');
    if (typeId === 'item') setResourceId(items[0]?.id || '');
    if (typeId === 'creature') setCreatureId(creatures[0]?.id || '');
    if (typeId === 'damage') setHalfDmg(branchKey === 'onSuccess');
    if (typeId === 'reveal_vtt') {
      setRevealKey(revealOptions[0]?.key || '');
      setRevealAudience('roller');
    }
  };

  const commitAdd = () => {
    const id = `ef_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    let nextEffect = null;

    if (addingType === 'damage') {
      if (!formula.trim()) return;
      nextEffect = { id, type: 'damage', formula: formula.trim(), damageType, half: Boolean(halfDmg) };
    } else if (addingType === 'condition') {
      nextEffect = { id, type: 'condition', condition };
    } else if (addingType === 'clue') {
      const res = descriptions.find(r => r.id === resourceId);
      if (!res) return;
      nextEffect = { id, type: 'clue', resourceId: res.id, resourceTitle: res.title || 'Pista', delivery: clueDelivery };
    } else if (addingType === 'item') {
      const res = items.find(r => r.id === resourceId);
      if (!res) return;
      nextEffect = { id, type: 'item', resourceId: res.id, resourceTitle: res.title || 'Objeto' };
    } else if (addingType === 'creature') {
      const cr = creatures.find(c => c.id === creatureId);
      if (!cr) return;
      nextEffect = { id, type: 'creature', creatureId: cr.id, creatureName: cr.name || 'Criatura' };
    } else if (addingType === 'narrative') {
      if (!narrativeText.trim()) return;
      nextEffect = { id, type: 'narrative', text: narrativeText.trim(), visibility: narrativeVis };
      setNarrativeText('');
    } else if (addingType === 'reveal_vtt') {
      const opt = revealOptions.find(o => o.key === revealKey);
      if (!opt) return;
      nextEffect = {
        id,
        type: 'reveal_vtt',
        targetKind: opt.targetKind,
        targetId: opt.targetId,
        targetLabel: opt.targetLabel,
        audience: revealAudience,
      };
    }

    if (nextEffect) {
      onChangeBranch([...(effects || []), nextEffect]);
      setAddingType(null);
    }
  };

  const removeEffect = (efId) => {
    onChangeBranch((effects || []).filter(e => e.id !== efId));
  };

  return (
    <div className={`rounded-xl border p-2.5 space-y-2 ${accentCls}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] uppercase font-bold tracking-wider flex items-center gap-1">
          <i className={`ph-bold ${branchKey === 'onSuccess' ? 'ph-check-circle text-[#1a5c2a]' : 'ph-warning-circle text-[#9b1c1c]'}`}></i>
          <span>{title} ({(effects || []).length})</span>
        </span>
      </div>

      {/* Saved effects */}
      {(effects || []).length > 0 && (
        <div className="space-y-1">
          {(effects || []).map(ef => {
            const meta = EFFECT_TYPES.find(t => t.id === ef.type) || EFFECT_TYPES[0];
            return (
              <div
                key={ef.id}
                className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-[#faf4e8] border border-[#8b6914]/30 text-[11px] text-[#2c1a0e]"
              >
                <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                  <i className={`ph-bold ${meta.icon} text-[#8b6914] text-xs flex-shrink-0`}></i>
                  <span className="truncate font-semibold">{formatEffectSummary(ef)}</span>
                </span>
                <button
                  type="button"
                  onClick={() => removeEffect(ef.id)}
                  className="text-[#a08060] hover:text-[#7a1c1c] flex-shrink-0 p-0.5"
                  title="Quitar consecuencia"
                >
                  <i className="ph-bold ph-x text-[10px]"></i>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Quick add buttons */}
      {!addingType ? (
        <div className="flex flex-wrap gap-1">
          {EFFECT_TYPES.map(t => (
            <button
              key={t.id}
              type="button"
              onClick={() => startAdd(t.id)}
              className="text-[9.5px] font-bold px-2 py-0.5 rounded-md bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#5c3317] border border-[#8b6914]/35 inline-flex items-center gap-1 transition-colors"
            >
              <i className={`ph-bold ${t.icon} text-[10px] text-[#8b6914]`}></i>
              <span>+ {t.label}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="p-2 rounded-lg bg-[#faf4e8] border border-[#8b6914]/45 space-y-2 text-[11px]">
          {addingType === 'damage' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="text"
                value={formula}
                onChange={e => setFormula(e.target.value)}
                placeholder="Ej. 2d6"
                className="w-20 text-xs font-mono font-bold bg-[#f0e6cc] border border-[#8b6914]/35 rounded px-2 py-1 text-[#2c1a0e]"
              />
              <select
                value={damageType}
                onChange={e => setDamageType(e.target.value)}
                className="flex-1 min-w-[110px] text-xs bg-[#f0e6cc] border border-[#8b6914]/35 rounded px-2 py-1 text-[#2c1a0e]"
              >
                {DAMAGE_TYPES.map(dt => <option key={dt} value={dt}>{dt}</option>)}
              </select>
              <label className="inline-flex items-center gap-1 text-[10.5px] text-[#2c1a0e] cursor-pointer">
                <input
                  type="checkbox"
                  checked={halfDmg}
                  onChange={e => setHalfDmg(e.target.checked)}
                  className="accent-[#8b6914]"
                />
                <span>Mitad</span>
              </label>
            </div>
          )}

          {addingType === 'condition' && (
            <select
              value={condition}
              onChange={e => setCondition(e.target.value)}
              className="w-full text-xs bg-[#f0e6cc] border border-[#8b6914]/35 rounded px-2 py-1 text-[#2c1a0e]"
            >
              {CONDITIONS.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          )}

          {addingType === 'clue' && (
            descriptions.length === 0 ? (
              <p className="text-[10.5px] italic text-[#8b6914]">
                No hay pistas o descripciones creadas aún en este módulo.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                <select
                  value={resourceId}
                  onChange={e => setResourceId(e.target.value)}
                  className="flex-1 min-w-[140px] text-xs bg-[#f0e6cc] border border-[#8b6914]/35 rounded px-2 py-1 text-[#2c1a0e]"
                >
                  {descriptions.map(r => <option key={r.id} value={r.id}>{r.title || 'Sin título'}</option>)}
                </select>
                <select
                  value={clueDelivery}
                  onChange={e => setClueDelivery(e.target.value)}
                  className="text-xs bg-[#f0e6cc] border border-[#8b6914]/35 rounded px-2 py-1 text-[#2c1a0e]"
                >
                  <option value="chat_private">Susurro privado</option>
                  <option value="chat_public">Chat público</option>
                  <option value="inventory">Al inventario</option>
                </select>
              </div>
            )
          )}

          {addingType === 'item' && (
            items.length === 0 ? (
              <p className="text-[10.5px] italic text-[#8b6914]">
                No hay objetos creados aún en este módulo.
              </p>
            ) : (
              <select
                value={resourceId}
                onChange={e => setResourceId(e.target.value)}
                className="w-full text-xs bg-[#f0e6cc] border border-[#8b6914]/35 rounded px-2 py-1 text-[#2c1a0e]"
              >
                {items.map(r => <option key={r.id} value={r.id}>{r.title || 'Objeto'}</option>)}
              </select>
            )
          )}

          {addingType === 'creature' && (
            creatures.length === 0 ? (
              <p className="text-[10.5px] italic text-[#8b6914]">
                No hay PNJs ni enemigos creados aún.
              </p>
            ) : (
              <select
                value={creatureId}
                onChange={e => setCreatureId(e.target.value)}
                className="w-full text-xs bg-[#f0e6cc] border border-[#8b6914]/35 rounded px-2 py-1 text-[#2c1a0e]"
              >
                {creatures.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            )
          )}

          {addingType === 'reveal_vtt' && (
            revealOptions.length === 0 ? (
              <p className="text-[10.5px] italic text-[#8b6914]">
                No hay elementos revelables en este módulo o escena todavía.
              </p>
            ) : (
              <div className="space-y-1.5">
                <select
                  value={revealKey}
                  onChange={e => setRevealKey(e.target.value)}
                  className="w-full text-xs bg-[#f0e6cc] border border-[#8b6914]/35 rounded px-2 py-1 text-[#2c1a0e]"
                >
                  {[...new Set(revealOptions.map(o => o.group))].map(grp => (
                    <optgroup key={grp} label={grp}>
                      {revealOptions.filter(o => o.group === grp).map(o => (
                        <option key={o.key} value={o.key}>{o.targetLabel}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <select
                  value={revealAudience}
                  onChange={e => setRevealAudience(e.target.value)}
                  className="w-full text-xs bg-[#f0e6cc] border border-[#8b6914]/35 rounded px-2 py-1 text-[#2c1a0e]"
                >
                  <option value="roller">Solo al PJ que tiró</option>
                  <option value="all">A todos los PJ</option>
                </select>
              </div>
            )
          )}

          {addingType === 'narrative' && (
            <div className="space-y-1.5">
              <textarea
                value={narrativeText}
                onChange={e => setNarrativeText(e.target.value)}
                rows={2}
                placeholder="Ej. El tabernero sonríe y te ofrece información clave... / Vomita y queda en desventaja..."
                className="w-full text-xs bg-[#f0e6cc] border border-[#8b6914]/35 rounded px-2 py-1 text-[#2c1a0e]"
              />
              <select
                value={narrativeVis}
                onChange={e => setNarrativeVis(e.target.value)}
                className="text-xs bg-[#f0e6cc] border border-[#8b6914]/35 rounded px-2 py-1 text-[#2c1a0e]"
              >
                <option value="private">Enviar en susurro privado al PJ</option>
                <option value="public">Publicar en Chat para todos</option>
                <option value="dm_only">Nota recordatorio (solo DM)</option>
              </select>
            </div>
          )}

          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setAddingType(null)}
              className="px-2 py-0.5 rounded text-[10px] font-bold text-[#6b4c2a] hover:bg-[#e8d4a8]"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={commitAdd}
              className="px-2.5 py-0.5 rounded bg-[#1a5c2a] hover:bg-[#134520] text-[#faf4e8] text-[10px] font-bold"
            >
              Añadir
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CheckConsequencesEditor({
  check,
  resources = [],
  containers = [],
  creatures = [],
  onChange,
}) {
  if (!check) return null;
  const descriptions = (resources || []).filter(r => r.type === 'description');
  const items = (resources || []).filter(r => r.type === 'item');
  const hazards = (resources || []).filter(r => r.type === 'hazard');
  const nonPlayers = (creatures || []).filter(c => c.type !== 'player');

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1.5">
      <BranchEditor
        branchKey="onSuccess"
        title="Si supera la CD"
        accentCls="bg-[#1a5c2a]/10 border-[#1a5c2a]/35 text-[#2c1a0e]"
        effects={check.onSuccess || []}
        descriptions={descriptions}
        items={items}
        hazards={hazards}
        containers={containers}
        check={check}
        creatures={nonPlayers}
        onChangeBranch={next => onChange?.({ onSuccess: next })}
      />
      <BranchEditor
        branchKey="onFailure"
        title="Si falla la CD"
        accentCls="bg-[#7a1c1c]/10 border-[#9b1c1c]/35 text-[#2c1a0e]"
        effects={check.onFailure || []}
        descriptions={descriptions}
        items={items}
        hazards={hazards}
        containers={containers}
        check={check}
        creatures={nonPlayers}
        onChangeBranch={next => onChange?.({ onFailure: next })}
      />
    </div>
  );
}

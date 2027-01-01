import { useState, useEffect } from 'react';
import { CLUE_CATEGORIES } from '../../utils/journalUtils.js';
import { ItemRpgIcon } from '../../utils/itemIcons.jsx';
import { DND_CHECK_GROUPS, getCheckModifierDetails } from '../../constants/dndChecks.js';
import CheckConsequencesEditor from '../modules/CheckConsequencesEditor.jsx';
import { PinRpgIcon } from '../RpgStatusIcons.jsx';
import { stripObsidianWikilinks } from '../../utils/obsidianImport.js';

export const MAP_PINS_STORAGE_KEY = 'dndTracker_TacticalMapPins';

export function loadMapPinsStore() {
  try {
    const raw = localStorage.getItem(MAP_PINS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveMapPinsStore(store) {
  try {
    localStorage.setItem(MAP_PINS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore quota errors
  }
}

export const PIN_KINDS = [
  { id: 'portal', label: 'Portal / Escena', icon: 'ph-door-open',   color: '#38bdf8', desc: 'Al hacer clic en Modo Jugar entra a otra escena y lleva a los PJs' },
  { id: 'object', label: 'Objeto / Trampa', icon: 'ph-package',     color: '#f59e0b', desc: 'Cofre, trampa, mecanismo o pista con tirada y consecuencias' },
  { id: 'note',   label: 'Nota Narrativa',  icon: 'ph-scroll',      color: '#c084fc', desc: 'Texto para leer en voz alta, compartir al Diario o recordatorio DM' },
];

export const PIN_KIND_MAP = Object.fromEntries(PIN_KINDS.map(k => [k.id, k]));

export const PIN_ICONS_BY_KIND = {
  portal: [
    { icon: 'ph-door-open',       label: 'Puerta' },
    { icon: 'ph-stairs',          label: 'Escaleras' },
    { icon: 'ph-ladder',          label: 'Escalera' },
    { icon: 'ph-house-line',      label: 'Taberna' },
    { icon: 'ph-storefront',      label: 'Tienda' },
    { icon: 'ph-castle-turret',   label: 'Fortaleza' },
    { icon: 'ph-mountains',       label: 'Cueva' },
    { icon: 'ph-tree',            label: 'Bosque' },
    { icon: 'ph-bridge',          label: 'Puente' },
    { icon: 'ph-anchor',          label: 'Puerto' },
    { icon: 'ph-tent',            label: 'Campamento' },
    { icon: 'ph-signpost',        label: 'Camino' },
    { icon: 'ph-compass',         label: 'Viaje' },
    { icon: 'ph-spiral',          label: 'Portal mágico' },
    { icon: 'ph-arrow-square-in', label: 'Entrada' },
    { icon: 'ph-arrow-square-out', label: 'Salida' },
  ],
  object: [
    { icon: 'ph-package',           label: 'Cofre' },
    { icon: 'ph-coins',             label: 'Oro' },
    { icon: 'ph-diamond',           label: 'Reliquia' },
    { icon: 'ph-key',               label: 'Llave' },
    { icon: 'ph-lock-simple',       label: 'Cerradura' },
    { icon: 'ph-flask',             label: 'Poción' },
    { icon: 'ph-sword',             label: 'Arma' },
    { icon: 'ph-shield',            label: 'Armadura' },
    { icon: 'ph-scroll',            label: 'Pergamino' },
    { icon: 'ph-magnifying-glass',  label: 'Pista' },
    { icon: 'ph-warning-octagon',   label: 'Trampa' },
    { icon: 'ph-flame',             label: 'Fuego' },
    { icon: 'ph-skull',             label: 'Veneno' },
    { icon: 'ph-lightning',         label: 'Runa' },
    { icon: 'ph-gear',              label: 'Mecanismo' },
    { icon: 'ph-gift',              label: 'Botín' },
  ],
  note: [
    { icon: 'ph-scroll',            label: 'Pergamino' },
    { icon: 'ph-book-open-text',    label: 'Diario' },
    { icon: 'ph-megaphone',         label: 'Voz alta' },
    { icon: 'ph-chat-circle-text',  label: 'Diálogo' },
    { icon: 'ph-eye',               label: 'Visual' },
    { icon: 'ph-ear',               label: 'Sonido' },
    { icon: 'ph-sparkle',           label: 'Magia' },
    { icon: 'ph-envelope-simple',   label: 'Carta' },
    { icon: 'ph-feather',           label: 'Inscripción' },
    { icon: 'ph-map-pin',           label: 'Lugar' },
    { icon: 'ph-question',          label: 'Misterio' },
    { icon: 'ph-info',              label: 'Aviso DM' },
  ],
};

// Flat deduplicated list preserved for backwards compatibility
export const PIN_ICON_CHOICES = (() => {
  const seen = new Set();
  const out = [];
  Object.values(PIN_ICONS_BY_KIND).flat().forEach(entry => {
    if (!seen.has(entry.icon)) {
      seen.add(entry.icon);
      out.push(entry);
    }
  });
  return out;
})();

function formatMod(n) {
  return n >= 0 ? `+${n}` : `${n}`;
}

function VisibilitySelector({ visibleTo = [], players = [], onChange, label = 'Visibilidad en mapa de PJ' }) {
  const isVisibleAll = visibleTo.includes('all');
  const isHidden = visibleTo.length === 0;
  const togglePlayer = (pid) => {
    if (isVisibleAll) {
      onChange([pid]);
      return;
    }
    const next = visibleTo.includes(pid)
      ? visibleTo.filter(x => x !== pid)
      : [...visibleTo, pid];
    onChange(next);
  };

  return (
    <div className="p-2.5 rounded-xl bg-[#120b05]/75 border border-[#8b6914]/35 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] uppercase font-bold tracking-wider text-[#f2d08b] inline-flex items-center gap-1">
          <i className={`ph-bold ${isHidden ? 'ph-eye-slash text-[#a08060]' : 'ph-eye text-[#4ade80]'} text-xs`}></i>
          {label}
        </span>
        <span className={`text-[9.5px] font-bold ${isHidden ? 'text-[#a08060]' : 'text-[#86efac]'}`}>
          {isHidden
            ? 'Oculto (solo DM)'
            : isVisibleAll
              ? 'Visible para todos'
              : `Visible para ${visibleTo.length} PJ`}
        </span>
      </div>
      <div className="flex flex-wrap gap-1">
        <button
          type="button"
          onClick={() => onChange([])}
          className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${
            isHidden
              ? 'bg-[#3d2512] text-[#f2e0b6] border-[#d4a84b]/60'
              : 'bg-[#1c120a] text-[#a08060] border-[#8b6914]/30 hover:text-[#f2e0b6]'
          }`}
        >
          Oculto
        </button>
        <button
          type="button"
          onClick={() => onChange(['all'])}
          className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${
            isVisibleAll
              ? 'bg-[#1a5c2a] text-[#dcfce7] border-[#4ade80]/55'
              : 'bg-[#1c120a] text-[#a08060] border-[#8b6914]/30 hover:text-[#dcfce7]'
          }`}
        >
          Todos
        </button>
        {players.map(p => {
          const active = isVisibleAll || visibleTo.includes(p.id);
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => togglePlayer(p.id)}
              className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${
                active
                  ? 'bg-[#14532d]/85 text-[#dcfce7] border-[#4ade80]/50'
                  : 'bg-[#1c120a] text-[#c9a96e] border-[#8b6914]/30 hover:bg-[#2c1a0e]'
              }`}
            >
              {p.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Modal de edición/creación de un Marcador Interactivo (Portal, Objeto/Trampa o Nota Narrativa)
 * en Modo Diseño del VTT.
 */
export function VttPinEditorModal({
  pin,
  allMaps = [],
  currentMapId = null,
  sessionMapIds = null,
  activeModuleId = null,
  hubMapId = '',
  knownQuests = [],
  players = [],
  moduleResources = [],
  sceneContainers = [],
  creatures = [],
  inJournal = false,
  initialJournalTargetIds = [],
  onSave,
  onDelete,
  onPickSpawnPoint,
  onClose,
}) {
  const isNew = !pin?.id;
  const initialTargetMapId = pin?.targetMapId || '';
  const initialTargetMissing = Boolean(initialTargetMapId && !allMaps.some(m => m.id === initialTargetMapId));
  const [kind, setKind] = useState(pin?.kind || 'portal');
  const [label, setLabel] = useState(pin?.label || '');
  const [icon, setIcon] = useState(
    pin?.icon || (pin?.kind === 'object' ? 'ph-package' : pin?.kind === 'note' ? 'ph-scroll' : 'ph-door-open')
  );
  const [targetMapId, setTargetMapId] = useState(
    (pin?.targetMapId && allMaps.some(m => m.id === pin.targetMapId))
      ? pin.targetMapId
      : (allMaps.find(m => m.id !== currentMapId)?.id || '')
  );
  const [spawnX, setSpawnX] = useState(typeof pin?.spawnX === 'number' ? pin.spawnX : 0.5);
  const [spawnY, setSpawnY] = useState(typeof pin?.spawnY === 'number' ? pin.spawnY : 0.5);
  const [autoMovePlayers, setAutoMovePlayers] = useState(pin?.autoMovePlayers !== false);
  const [autoProjectPlayers, setAutoProjectPlayers] = useState(pin?.autoProjectPlayers !== false);
  const [createReturnPortal, setCreateReturnPortal] = useState(isNew || initialTargetMissing);
  const [visibleTo, setVisibleTo] = useState(Array.isArray(pin?.visibleTo) ? [...pin.visibleTo] : []);
  const [allowPlayerUse, setAllowPlayerUse] = useState(Boolean(pin?.allowPlayerUse));
  const [description, setDescription] = useState(pin?.description || '');
  const [dcCheck, setDcCheck] = useState(pin?.dcCheck || '');
  const [checkSkill, setCheckSkill] = useState(pin?.checkSkill || '');
  const [checkDc, setCheckDc] = useState(pin?.checkDc ? String(pin.checkDc) : '14');
  const [onSuccess, setOnSuccess] = useState(Array.isArray(pin?.onSuccess) ? pin.onSuccess : []);
  const [onFailure, setOnFailure] = useState(Array.isArray(pin?.onFailure) ? pin.onFailure : []);
  const [showConsequences, setShowConsequences] = useState(
    (Array.isArray(pin?.onSuccess) && pin.onSuccess.length > 0)
    || (Array.isArray(pin?.onFailure) && pin.onFailure.length > 0)
  );
  const [resourceId, setResourceId] = useState(pin?.resourceId || '');
  const [containerId, setContainerId] = useState(pin?.containerId || '');
  const [hazardId, setHazardId] = useState(pin?.hazardId || '');
  const [containedResourceIds, setContainedResourceIds] = useState(
    Array.isArray(pin?.containedResourceIds) ? [...pin.containedResourceIds] : []
  );
  const [quest, setQuest] = useState(pin?.quest || '');
  const [category, setCategory] = useState(pin?.category || 'clue');
  const [shareToJournal, setShareToJournal] = useState(Boolean(inJournal));
  const [journalTargetIds, setJournalTargetIds] = useState(
    Array.isArray(initialJournalTargetIds) ? [...initialJournalTargetIds] : []
  );

  const otherMaps = allMaps.filter(m => m.id !== currentMapId);
  const sessionOtherMaps = sessionMapIds && sessionMapIds.size > 0
    ? otherMaps.filter(m => sessionMapIds.has(m.id))
    : [];
  const activeModOtherMaps = otherMaps.filter(m =>
    !sessionOtherMaps.some(s => s.id === m.id) &&
    (!activeModuleId || m.moduleId === activeModuleId)
  );
  const restOtherMaps = otherMaps.filter(m =>
    !sessionOtherMaps.some(s => s.id === m.id) &&
    !activeModOtherMaps.some(a => a.id === m.id)
  );
  const hasMultipleGroups = [sessionOtherMaps, activeModOtherMaps, restOtherMaps].filter(g => g.length > 0).length > 1;
  const targetMap = allMaps.find(m => m.id === targetMapId) || null;

  const itemResources = moduleResources.filter(r => r.type === 'item');
  const hazardResources = moduleResources.filter(r => r.type === 'hazard');
  const descResources = moduleResources.filter(r => r.type === 'description');
  const activeIconChoices = PIN_ICONS_BY_KIND[kind] || PIN_ICONS_BY_KIND.note;

  const handleKindChange = (nextKind) => {
    setKind(nextKind);
    const list = PIN_ICONS_BY_KIND[nextKind] || PIN_ICONS_BY_KIND.note;
    if (!list.some(ic => ic.icon === icon)) {
      setIcon(list[0].icon);
    }
  };

  const handleVisibleToChange = (nextVisibleTo) => {
    const wasHidden = visibleTo.length === 0;
    setVisibleTo(nextVisibleTo);
    if (kind === 'portal' && wasHidden && nextVisibleTo.length > 0) {
      setAllowPlayerUse(true);
    }
    if (nextVisibleTo.length === 0 && kind === 'portal') {
      setAllowPlayerUse(false);
    }
  };

  const handleImportResource = (selectedVal) => {
    if (!selectedVal) return;
    const [rKind, rId] = selectedVal.split(':');
    if (!rId) return;

    if (rKind === 'container') {
      const ctr = sceneContainers.find(c => c.id === rId);
      if (!ctr) return;
      setContainerId(ctr.id);
      setResourceId('');
      setHazardId('');
      setContainedResourceIds(Array.isArray(ctr.itemIds) ? [...ctr.itemIds] : []);
      setLabel(ctr.title || 'Contenedor');
      setIcon('ph-package');
      if (ctr.description) setDescription(ctr.description);
      return;
    }

    const res = moduleResources.find(r => r.id === rId);
    if (!res) return;
    setContainerId('');
    setContainedResourceIds([]);

    if (rKind === 'hazard') {
      setHazardId(res.id);
      setResourceId('');
      setLabel(res.title || 'Peligro / Trampa');
      setIcon('ph-warning-octagon');
      const descParts = [
        res.content || res.description || '',
        res.damageOrEffect ? `Daño / efecto: ${res.damageOrEffect}` : '',
        res.dmNotes ? `Notas DM: ${res.dmNotes}` : '',
      ].filter(Boolean);
      setDescription(descParts.join('\n'));
      const dcMatch = String(res.disarmDc || res.detectDc || '').match(/\d+/);
      if (dcMatch) {
        setCheckSkill('Salvación de Destreza');
        setCheckDc(dcMatch[0]);
      }
      setCategory('danger');
      return;
    }

    setResourceId(res.id);
    setHazardId('');
    setLabel(res.title || (rKind === 'item' ? 'Objeto' : 'Pista'));
    if (rKind === 'item') {
      setIcon(res.rarity ? 'ph-diamond' : 'ph-package');
      const extra = [
        res.price ? `Precio: ${res.price}` : '',
        Number(res.weight) > 0 ? `Peso: ${res.weight} lb` : '',
      ].filter(Boolean).join(' · ');
      const body = res.content || res.description || '';
      setDescription([extra, body].filter(Boolean).join('\n'));
    } else {
      if (kind === 'object') setIcon('ph-magnifying-glass');
      else setIcon('ph-scroll');
      setDescription(res.content || res.description || '');
      if (res.category) setCategory(res.category);
    }
  };

  const toggleJournalTarget = (pid) => {
    setJournalTargetIds(prev => (
      prev.includes(pid) ? prev.filter(x => x !== pid) : [...prev, pid]
    ));
  };

  const computedDcSummary = checkSkill
    ? `${checkSkill} CD ${Number(checkDc) || 10}`
    : dcCheck.trim();

  const buildPayload = () => ({
    ...pin,
    kind,
    label: label.trim() || (kind === 'portal' ? (targetMap?.title || 'Ir a escena') : kind === 'object' ? 'Objeto interactivo' : 'Nota narrativa'),
    icon,
    visibleTo,
    allowPlayerUse: kind === 'portal' && visibleTo.length > 0 ? Boolean(allowPlayerUse) : false,
    targetMapId: kind === 'portal' ? targetMapId : '',
    spawnX: kind === 'portal' ? spawnX : 0.5,
    spawnY: kind === 'portal' ? spawnY : 0.5,
    autoMovePlayers: kind === 'portal' ? autoMovePlayers : false,
    autoProjectPlayers: kind === 'portal' ? autoProjectPlayers : false,
    createReturnPortal: kind === 'portal' ? createReturnPortal : false,
    description: description.trim(),
    dcCheck: kind === 'object' ? computedDcSummary : '',
    checkSkill: kind === 'object' ? checkSkill : '',
    checkDc: kind === 'object' && checkSkill ? (Number(checkDc) || 10) : 0,
    onSuccess: kind === 'object' ? onSuccess : [],
    onFailure: kind === 'object' ? onFailure : [],
    resourceId: kind !== 'portal' ? resourceId : '',
    containerId: kind === 'object' ? containerId : '',
    hazardId: kind === 'object' ? hazardId : '',
    containedResourceIds: kind === 'object' && containerId ? containedResourceIds : [],
    quest: kind !== 'portal' ? quest.trim() : '',
    category: kind !== 'portal' ? category : 'clue',
    shareToJournal: kind !== 'portal' ? Boolean(shareToJournal) : false,
    journalTargetIds: kind !== 'portal' ? journalTargetIds : [],
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (kind === 'portal' && !targetMapId) return;
    onSave(buildPayload());
  };

  const hasImportableObjectResources =
    itemResources.length > 0 || hazardResources.length > 0 || sceneContainers.length > 0 || descResources.length > 0;

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={e => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl bg-[#1c120a] border-2 border-[#d4a84b]/70 text-[#f2e0b6] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 py-3 bg-[#2a1c10] border-b border-[#8b6914]/45 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <i className="ph-bold ph-map-pin-plus text-[#d4a84b] text-base"></i>
            <h3 className="font-cinzel font-bold text-sm text-[#f2d08b]">
              {isNew ? 'Nuevo punto interactivo' : 'Editar punto interactivo'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#c9a96e] hover:text-white rounded"
          >
            <i className="ph-bold ph-x text-sm"></i>
          </button>
        </div>

        <div className="p-4 space-y-3 max-h-[76vh] overflow-y-auto custom-scrollbar text-xs">
          {/* Kind selector */}
          <div className="grid grid-cols-3 gap-1.5">
            {PIN_KINDS.map(k => (
              <button
                key={k.id}
                type="button"
                onClick={() => handleKindChange(k.id)}
                className={`flex flex-col items-center gap-1 p-2 rounded-xl border text-center transition-all ${
                  kind === k.id
                    ? 'bg-[#3d2512] border-[#d4a84b] text-[#f2d08b] shadow'
                    : 'bg-[#24170c] border-[#8b6914]/35 text-[#c9a96e] hover:bg-[#2c1a0e]'
                }`}
              >
                <PinRpgIcon icon={k.icon} size={17} style={{ color: k.color }} />
                <span className="text-[10.5px] font-bold leading-tight">{k.label}</span>
              </button>
            ))}
          </div>

          {/* Title */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#c9a96e] mb-1">
              Nombre del marcador
            </label>
            <input
              type="text"
              value={label}
              onChange={e => setLabel(e.target.value)}
              placeholder={
                kind === 'portal'
                  ? 'Ej. Entrar a la Taberna del Dragón'
                  : kind === 'object'
                    ? 'Ej. Cofre con trampa / Palanca oculta'
                    : 'Ej. Texto al entrar a la sala'
              }
              autoFocus
              className="w-full px-3 py-1.5 rounded-lg bg-[#120b05] border border-[#8b6914]/50 text-xs text-[#f2e0b6] focus:outline-none focus:border-[#d4a84b]"
            />
          </div>

          {/* Context-specific Icon Picker */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#c9a96e] mb-1">
              Ícono en el mapa ({PIN_KIND_MAP[kind]?.label})
            </label>
            <div className="grid grid-cols-4 gap-1">
              {activeIconChoices.map(ic => (
                <button
                  key={ic.icon}
                  type="button"
                  onClick={() => setIcon(ic.icon)}
                  title={ic.label}
                  className={`py-1.5 px-1 rounded-lg border flex flex-col items-center justify-center gap-0.5 transition-colors ${
                    icon === ic.icon
                      ? 'bg-[#d4a84b] text-[#1a0e05] border-[#f2d08b]'
                      : 'bg-[#24170c] text-[#c9a96e] border-[#8b6914]/35 hover:bg-[#3d2512]'
                  }`}
                >
                  <PinRpgIcon icon={ic.icon} size={15} />
                  <span className="text-[9px] font-bold leading-tight truncate max-w-full">
                    {ic.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Portal specific fields */}
          {kind === 'portal' && (
            <div className="space-y-2.5 p-3 rounded-xl bg-[#0c4a6e]/20 border border-[#38bdf8]/40">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#7dd3fc] mb-1">
                  Escena destino
                </label>
                {otherMaps.length === 0 ? (
                  <p className="text-[11px] text-[#fca5a5]">
                    Necesitas al menos 2 mapas en Módulos &gt; Recursos para enlazar escenas.
                  </p>
                ) : (
                  <select
                    value={targetMapId}
                    onChange={e => {
                      const nextId = e.target.value;
                      setTargetMapId(nextId);
                      if (nextId && nextId !== initialTargetMapId) {
                        setCreateReturnPortal(true);
                      }
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#120b05] border border-[#38bdf8]/50 text-xs font-bold text-[#f2e0b6] focus:outline-none focus:border-[#38bdf8]"
                  >
                    <option value="">Elegir escena</option>
                    {hasMultipleGroups ? (
                      <>
                        {sessionOtherMaps.length > 0 && (
                          <optgroup label="En esta sesión" className="bg-[#1c120a] text-[#fde68a]">
                            {sessionOtherMaps.map(m => (
                              <option key={m.id} value={m.id} className="bg-[#1c120a] text-[#f2e0b6]">
                                {m.id === hubMapId ? '★ ' : ''}{m.title}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {activeModOtherMaps.length > 0 && (
                          <optgroup label="Otros mapas del módulo" className="bg-[#1c120a] text-[#c9a96e]">
                            {activeModOtherMaps.map(m => (
                              <option key={m.id} value={m.id} className="bg-[#1c120a] text-[#f2e0b6]">
                                {m.id === hubMapId ? '★ ' : ''}{m.title}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {restOtherMaps.length > 0 && (
                          <optgroup label="Otros módulos" className="bg-[#1c120a] text-[#a08060]">
                            {restOtherMaps.map(m => (
                              <option key={m.id} value={m.id} className="bg-[#1c120a] text-[#f2e0b6]">
                                {m.id === hubMapId ? '★ ' : ''}{m.moduleName} · {m.title}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </>
                    ) : (
                      otherMaps.map(m => (
                        <option key={m.id} value={m.id} className="bg-[#1c120a] text-[#f2e0b6]">
                          {m.id === hubMapId ? '★ ' : ''}{m.moduleName} · {m.title}
                        </option>
                      ))
                    )}
                  </select>
                )}
              </div>

              {targetMapId && onPickSpawnPoint && (
                <div className="flex items-center justify-between gap-2 bg-[#120b05]/70 border border-[#38bdf8]/30 rounded-lg px-2.5 py-1.5">
                  <div className="text-[10.5px] text-[#bae6fd]">
                    Llegada: <strong className="font-mono">{Math.round(spawnX * 100)}%, {Math.round(spawnY * 100)}%</strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPickSpawnPoint(buildPayload())}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#0284c7] hover:bg-[#0369a1] text-white text-[10.5px] font-bold transition-colors"
                  >
                    <i className="ph-bold ph-crosshair text-xs"></i>
                    Elegir en el mapa destino
                  </button>
                </div>
              )}

              <label className="flex items-center gap-2 text-[11px] text-[#e0f2fe] cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoMovePlayers}
                  onChange={e => setAutoMovePlayers(e.target.checked)}
                  className="accent-[#38bdf8]"
                />
                <span>Mover automáticamente a los PJs al punto de entrada</span>
              </label>

              <label className="flex items-center gap-2 text-[11px] text-[#e0f2fe] cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoProjectPlayers}
                  onChange={e => setAutoProjectPlayers(e.target.checked)}
                  className="accent-[#38bdf8]"
                />
                <span>Proyectar la nueva escena a los jugadores (si hay sesión online)</span>
              </label>

              {targetMapId && (
                <label className="flex items-center gap-2 text-[11px] text-[#fef3c7] cursor-pointer pt-1 border-t border-[#38bdf8]/25">
                  <input
                    type="checkbox"
                    checked={createReturnPortal}
                    onChange={e => setCreateReturnPortal(e.target.checked)}
                    className="accent-[#f59e0b]"
                  />
                  <span>
                    {isNew
                      ? 'Crear también portal de regreso en la escena destino'
                      : 'Crear / actualizar portal de regreso en la escena destino'}
                  </span>
                </label>
              )}

              <VisibilitySelector
                visibleTo={visibleTo}
                players={players}
                onChange={handleVisibleToChange}
                label="Visibilidad del portal para PJ"
              />

              {visibleTo.length > 0 && (
                <label className="flex items-center gap-2 text-[11px] text-[#dcfce7] bg-[#14532d]/35 border border-[#4ade80]/35 rounded-lg px-2.5 py-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowPlayerUse}
                    onChange={e => setAllowPlayerUse(e.target.checked)}
                    className="accent-[#4ade80]"
                  />
                  <span>Permitir que los jugadores crucen este portal por sí solos</span>
                </label>
              )}
            </div>
          )}

          {/* Object / Trap fields */}
          {kind === 'object' && (
            <div className="space-y-3">
              {hasImportableObjectResources && (
                <div className="p-2.5 rounded-xl bg-[#2a1d0c]/60 border border-[#d4a84b]/35 space-y-1">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#f2d08b]">
                    Importar recurso existente (opcional)
                  </label>
                  <select
                    defaultValue=""
                    onChange={e => {
                      handleImportResource(e.target.value);
                      e.target.value = '';
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#120b05] border border-[#8b6914]/50 text-xs text-[#f2e0b6] focus:outline-none focus:border-[#d4a84b]"
                  >
                    <option value="">Elegir recurso del módulo o escena...</option>
                    {itemResources.length > 0 && (
                      <optgroup label="Objetos y Tesoros" className="bg-[#1c120a] text-[#fde68a]">
                        {itemResources.map(r => (
                          <option key={r.id} value={`item:${r.id}`} className="bg-[#1c120a] text-[#f2e0b6]">
                            {r.title || 'Objeto'}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {hazardResources.length > 0 && (
                      <optgroup label="Peligros y Trampas" className="bg-[#1c120a] text-[#fca5a5]">
                        {hazardResources.map(r => (
                          <option key={r.id} value={`hazard:${r.id}`} className="bg-[#1c120a] text-[#f2e0b6]">
                            {r.title || 'Peligro / Trampa'}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {sceneContainers.length > 0 && (
                      <optgroup label="Contenedores de la escena" className="bg-[#1c120a] text-[#f59e0b]">
                        {sceneContainers.map(c => (
                          <option key={c.id} value={`container:${c.id}`} className="bg-[#1c120a] text-[#f2e0b6]">
                            {c.title || 'Contenedor'} ({(c.itemIds || []).length} obj.)
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {descResources.length > 0 && (
                      <optgroup label="Pistas y Descripciones" className="bg-[#1c120a] text-[#93c5fd]">
                        {descResources.map(r => (
                          <option key={r.id} value={`description:${r.id}`} className="bg-[#1c120a] text-[#f2e0b6]">
                            {r.title || 'Pista'}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                  {(resourceId || containerId || hazardId) && (
                    <div className="flex items-center justify-between text-[10px] text-[#86efac] pt-0.5">
                      <span>
                        <i className="ph-bold ph-link mr-1"></i>
                        Vinculado a {containerId ? 'contenedor de escena' : hazardId ? 'peligro del módulo' : 'recurso del módulo'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setResourceId('');
                          setContainerId('');
                          setHazardId('');
                          setContainedResourceIds([]);
                        }}
                        className="text-[#fca5a5] hover:underline font-bold"
                      >
                        Desvincular
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Structured check + consequences */}
              <div className="p-2.5 rounded-xl bg-[#0c2d42]/35 border border-[#38bdf8]/35 space-y-2">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#7dd3fc]">
                  Prueba / Salvación asociada (opcional)
                </label>
                <div className="flex items-center gap-1.5">
                  <select
                    value={checkSkill}
                    onChange={e => setCheckSkill(e.target.value)}
                    className="flex-1 min-w-0 px-2 py-1.5 rounded-lg bg-[#120b05] border border-[#38bdf8]/40 text-xs font-semibold text-[#e0f2fe] focus:outline-none focus:border-[#38bdf8]"
                  >
                    <option value="">Sin tirada automática</option>
                    {DND_CHECK_GROUPS.map(group => (
                      <optgroup key={group.label} label={group.label} className="bg-[#1c120a] text-[#7dd3fc]">
                        {group.options.map(opt => (
                          <option key={opt.value} value={opt.value} className="bg-[#1c120a] text-[#f2e0b6]">
                            {opt.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                  {checkSkill && (
                    <label className="inline-flex items-center gap-1 text-[10px] font-bold text-[#7dd3fc] flex-shrink-0">
                      CD
                      <input
                        type="number"
                        min={1}
                        max={35}
                        value={checkDc}
                        onChange={e => setCheckDc(e.target.value)}
                        className="w-14 text-center px-1.5 py-1.5 rounded-lg bg-[#120b05] border border-[#38bdf8]/45 text-xs font-bold text-[#e0f2fe] focus:outline-none focus:border-[#38bdf8]"
                      />
                    </label>
                  )}
                </div>
                {!checkSkill && (
                  <input
                    type="text"
                    value={dcCheck}
                    onChange={e => setDcCheck(e.target.value)}
                    placeholder="Nota manual opcional (ej. Requiere llave antigua)"
                    className="w-full px-2.5 py-1 rounded-lg bg-[#120b05] border border-[#8b6914]/40 text-[11px] text-[#f2e0b6] focus:outline-none focus:border-[#d4a84b]"
                  />
                )}
                {checkSkill && (
                  <div>
                    <button
                      type="button"
                      onClick={() => setShowConsequences(v => !v)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#d4a84b]/45 text-[10.5px] font-bold text-[#f2d08b]"
                    >
                      <i className="ph-bold ph-sparkle text-xs"></i>
                      <span>
                        Consecuencias ({onSuccess.length + onFailure.length})
                      </span>
                      <i className={`ph-bold ${showConsequences ? 'ph-caret-up' : 'ph-caret-down'} text-[10px]`}></i>
                    </button>
                    {showConsequences && (
                      <div className="mt-2 p-2 rounded-xl bg-[#f2e8d5] text-[#2c1a0e] border border-[#8b6914]/50">
                        <CheckConsequencesEditor
                          check={{ id: pin?.id || 'draft', skill: checkSkill, dc: Number(checkDc) || 10, onSuccess, onFailure }}
                          resources={moduleResources}
                          containers={sceneContainers}
                          creatures={creatures}
                          onChange={(patch) => {
                            if (patch.onSuccess !== undefined) setOnSuccess(patch.onSuccess);
                            if (patch.onFailure !== undefined) setOnFailure(patch.onFailure);
                          }}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#c9a96e] mb-1">
                  Descripción / Contenido / Efecto
                </label>
                <textarea
                  rows={4}
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder="Qué encuentran al abrirlo, qué activa la trampa o qué pista contiene..."
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#120b05] border border-[#8b6914]/50 text-xs text-[#f2e0b6] focus:outline-none focus:border-[#d4a84b] resize-y"
                />
              </div>

              <VisibilitySelector
                visibleTo={visibleTo}
                players={players}
                onChange={handleVisibleToChange}
              />
            </div>
          )}

          {/* Narrative Note fields */}
          {kind === 'note' && (
            <div className="space-y-3">
              {descResources.length > 0 && (
                <div className="p-2.5 rounded-xl bg-[#3b1c5a]/25 border border-[#c084fc]/35 space-y-1">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#e9d5ff]">
                    Importar desde Pistas / Descripciones (opcional)
                  </label>
                  <select
                    defaultValue=""
                    onChange={e => {
                      handleImportResource(e.target.value);
                      e.target.value = '';
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#120b05] border border-[#c084fc]/40 text-xs text-[#f2e0b6] focus:outline-none focus:border-[#c084fc]"
                  >
                    <option value="">Elegir pista o descripción...</option>
                    {descResources.map(r => (
                      <option key={r.id} value={`description:${r.id}`} className="bg-[#1c120a] text-[#f2e0b6]">
                        {r.title || 'Pista / Descripción'}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#c9a96e] mb-1">
                  Texto narrativo / Notas DM
                </label>
                <textarea
                  rows={4}
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder="Lo que describes cuando los jugadores se acercan a este punto..."
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#120b05] border border-[#8b6914]/50 text-xs text-[#f2e0b6] focus:outline-none focus:border-[#d4a84b] resize-y"
                />
              </div>

              <VisibilitySelector
                visibleTo={visibleTo}
                players={players}
                onChange={handleVisibleToChange}
              />
            </div>
          )}

          {/* Journal / Mobile sharing card for both Object and Note */}
          {kind !== 'portal' && (
            <div className="p-2.5 rounded-xl bg-[#2a1c10]/70 border border-[#d4a84b]/35 space-y-2">
              <label className="flex items-center justify-between gap-2 cursor-pointer select-none">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#f2d08b]">
                  <i className="ph-bold ph-book-open-text text-sm text-[#d4a84b]"></i>
                  <span>Enviar al Diario de los jugadores (Celulares)</span>
                </span>
                <input
                  type="checkbox"
                  checked={shareToJournal}
                  onChange={e => setShareToJournal(e.target.checked)}
                  className="accent-[#d4a84b] w-3.5 h-3.5"
                />
              </label>

              {shareToJournal && players.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[9.5px] uppercase font-bold tracking-wider text-[#c9a96e]">
                    Destinatarios del Diario
                  </div>
                  <div className="flex flex-wrap gap-1">
                    <button
                      type="button"
                      onClick={() => setJournalTargetIds([])}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${
                        journalTargetIds.length === 0
                          ? 'bg-[#d4a84b] text-[#1a0e05] border-[#f2d08b]'
                          : 'bg-[#1c120a] text-[#c9a96e] border-[#8b6914]/35 hover:bg-[#3d2512]'
                      }`}
                    >
                      Todos los PJ
                    </button>
                    {players.map(p => {
                      const active = journalTargetIds.includes(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => toggleJournalTarget(p.id)}
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${
                            active
                              ? 'bg-[#5c3317] text-[#fef3c7] border-[#f59e0b]/70'
                              : 'bg-[#1c120a] text-[#c9a96e] border-[#8b6914]/35 hover:bg-[#3d2512]'
                          }`}
                        >
                          {p.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-0.5">
                <div>
                  <label className="block text-[9.5px] font-bold uppercase tracking-wider text-[#c9a96e] mb-0.5">
                    Trama / Misión
                  </label>
                  <input
                    type="text"
                    list="vtt-pin-quests-list"
                    value={quest}
                    onChange={e => setQuest(e.target.value)}
                    placeholder="Opcional (ej. Culto del Dragón)"
                    className="w-full px-2.5 py-1 rounded-lg bg-[#120b05] border border-[#8b6914]/50 text-[11px] text-[#f2e0b6] focus:outline-none focus:border-[#d4a84b]"
                  />
                  <datalist id="vtt-pin-quests-list">
                    {knownQuests.map(q => <option key={q} value={q} />)}
                  </datalist>
                </div>
                <div>
                  <label className="block text-[9.5px] font-bold uppercase tracking-wider text-[#c9a96e] mb-0.5">
                    Categoría de Diario
                  </label>
                  <select
                    value={category}
                    onChange={e => setCategory(e.target.value)}
                    className="w-full px-2.5 py-1 rounded-lg bg-[#120b05] border border-[#8b6914]/50 text-[11px] font-bold text-[#f2e0b6] focus:outline-none focus:border-[#d4a84b]"
                  >
                    {CLUE_CATEGORIES.map(c => (
                      <option key={c.id} value={c.id} className="bg-[#1c120a] text-[#f2e0b6]">
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-[#140d07] border-t border-[#8b6914]/35 flex items-center justify-between gap-2">
          {!isNew && onDelete ? (
            <button
              type="button"
              onClick={() => onDelete(pin.id)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#7a1c1c]/80 hover:bg-[#991b1b] text-[#fee2e2] text-xs font-bold"
            >
              <i className="ph-bold ph-trash text-xs"></i>
              Eliminar
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg text-xs font-bold text-[#c9a96e] hover:bg-[#2c1a0e]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={kind === 'portal' && !targetMapId}
              className="px-3.5 py-1.5 rounded-lg bg-[#d4a84b] hover:bg-[#e5bd62] text-[#1a0e05] text-xs font-bold disabled:opacity-40"
            >
              {isNew ? 'Crear marcador' : 'Guardar'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

/**
 * Popover limpio al hacer clic en una Nota u Objeto/Trampa en Modo Jugar.
 */
export function VttPinPlayPopover({
  pin,
  inJournal = false,
  journalTargetIds = [],
  players = [],
  isUnderFog = false,
  onUpdateVisibleTo = null,
  onSendCheckRequest = null,
  onToggleTriggered,
  onSendToJournal,
  onSendToChat,
  onGiveItem = null,
  onOpenResource = null,
  onRemovePin = null,
  containerItems = null,
  onGiveContainerItem = null,
  onResetContainerItem = null,
  onEdit,
  onClose,
}) {
  const [reqSkill, setReqSkill] = useState(pin?.checkSkill || 'Investigación');
  const [reqDc, setReqDc] = useState(String(pin?.checkDc || 14));
  const [reqPlayerIds, setReqPlayerIds] = useState([]);
  const [reqPrivate, setReqPrivate] = useState(false);
  const [reqAutoExec, setReqAutoExec] = useState(true);
  const [selectedJournalIds, setSelectedJournalIds] = useState(
    Array.isArray(journalTargetIds) ? [...journalTargetIds] : []
  );

  useEffect(() => {
    setReqSkill(pin?.checkSkill || 'Investigación');
    setReqDc(String(pin?.checkDc || 14));
    setReqPlayerIds([]);
    setReqPrivate(false);
    setReqAutoExec(true);
    setSelectedJournalIds(Array.isArray(journalTargetIds) ? [...journalTargetIds] : []);
  }, [pin?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!pin) return null;
  const meta = PIN_KIND_MAP[pin.kind] || PIN_KIND_MAP.note;
  const visibleTo = Array.isArray(pin.visibleTo) ? pin.visibleTo : [];
  const allReqSelected = reqPlayerIds.length === 0;
  const effectCount = (pin.onSuccess?.length || 0) + (pin.onFailure?.length || 0);

  const toggleReqPlayer = (pid) => {
    setReqPlayerIds(prev => (prev.includes(pid) ? prev.filter(x => x !== pid) : [...prev, pid]));
  };

  const toggleJournalTarget = (pid) => {
    setSelectedJournalIds(prev => (prev.includes(pid) ? prev.filter(x => x !== pid) : [...prev, pid]));
  };

  const handleSendCheck = () => {
    if (!onSendCheckRequest) return;
    const targetIds = allReqSelected ? players.map(p => p.id) : reqPlayerIds;
    const targetNames = allReqSelected
      ? []
      : players.filter(p => reqPlayerIds.includes(p.id)).map(p => p.name);
    onSendCheckRequest(pin, {
      skill: reqSkill,
      dc: Number(reqDc) || 0,
      allowedCreatureIds: allReqSelected ? [] : reqPlayerIds,
      allowedCreatureNames: targetNames,
      isPrivate: reqPrivate && targetIds.length > 0,
      targetCreatureIds: reqPrivate ? targetIds : [],
      autoExecute: Boolean(reqAutoExec),
    });
  };

  return (
    <div
      className="fixed inset-0 z-[65] bg-black/45 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-[#1c120a] border-2 border-[#d4a84b]/70 text-[#f2e0b6] shadow-2xl overflow-hidden"
      >
        <div className="px-4 py-3 bg-[#2a1c10] border-b border-[#8b6914]/45 flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 border border-white/15"
              style={{ backgroundColor: `${meta.color}25`, color: meta.color }}
            >
              <PinRpgIcon icon={pin.icon || meta.icon} size={17} />
            </div>
            <div className="min-w-0">
              <div className="text-[9.5px] font-bold uppercase tracking-wider text-[#c9a96e]">
                {meta.label}
              </div>
              <h3 className="font-cinzel font-bold text-sm text-[#f2d08b] truncate">
                {pin.label}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#c9a96e] hover:text-white rounded"
          >
            <i className="ph-bold ph-x text-sm"></i>
          </button>
        </div>

        <div className="p-4 space-y-3 max-h-[76vh] overflow-y-auto custom-scrollbar text-xs">
          {pin.dcCheck && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#4a1c6b]/45 border border-[#c084fc]/45 text-[#f3e8ff] font-bold text-[11px]">
              <i className="ph-bold ph-dice-twenty text-xs text-[#c084fc]"></i>
              <span>{pin.dcCheck}</span>
            </div>
          )}

          {pin.description && !containerItems ? (
            <p className="text-xs text-[#f2e0b6] whitespace-pre-wrap leading-relaxed bg-[#120b05]/70 border border-[#8b6914]/30 rounded-xl p-3">
              {stripObsidianWikilinks(pin.description)}
            </p>
          ) : !containerItems ? (
            <p className="text-[11px] text-[#a08060] italic">Sin descripción añadida.</p>
          ) : null}

          {Array.isArray(containerItems) && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-[10px] uppercase font-bold tracking-wider text-[#c9a96e]">
                <span className="inline-flex items-center gap-1">
                  <i className="ph-bold ph-package text-[#f59e0b]"></i>
                  Contenido ({containerItems.length})
                </span>
                <span className="text-[9.5px] font-normal text-[#a08060]">
                  Entrega cada objeto por separado
                </span>
              </div>
              {containerItems.length === 0 ? (
                <p className="text-[11px] text-[#a08060] italic bg-[#120b05]/70 border border-[#8b6914]/30 rounded-xl p-3">
                  Este contenedor está vacío.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-56 overflow-y-auto custom-scrollbar pr-0.5">
                  {containerItems.map(it => {
                    const deliveredTo = pin.deliveredItems?.[it.id] || '';
                    return (
                      <div
                        key={it.id}
                        className={`px-2.5 py-2 rounded-xl border flex items-center justify-between gap-2 ${
                          deliveredTo
                            ? 'bg-[#14532d]/20 border-[#4ade80]/35'
                            : 'bg-[#120b05]/80 border-[#8b6914]/35'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <span className="w-6 h-6 rounded-lg bg-[#231811] border border-[#8b6914]/45 inline-flex items-center justify-center flex-shrink-0">
                            <ItemRpgIcon item={it} size={13} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className={`text-xs font-bold truncate ${deliveredTo ? 'text-[#86efac]' : 'text-[#f2e0b6]'}`}>
                              {it.title || 'Objeto'}
                            </div>
                            <div className="text-[10px] text-[#a08060] flex items-center gap-1.5">
                              {it.price && <span>{it.price}</span>}
                              {Number(it.weight) > 0 && <span>{it.weight} lb</span>}
                            </div>
                          </div>
                        </div>

                        {deliveredTo ? (
                          <div className="flex items-center gap-1 flex-shrink-0">
                            <span className="text-[10px] font-bold px-2 py-1 rounded-lg bg-[#14532d]/70 border border-[#4ade80]/45 text-[#dcfce7] inline-flex items-center gap-1">
                              <i className="ph-bold ph-check-circle text-[#4ade80] text-[11px]"></i>
                              <span>Entregado a {deliveredTo}</span>
                            </span>
                            {onResetContainerItem && (
                              <button
                                type="button"
                                onClick={() => onResetContainerItem(it.id)}
                                className="p-1 text-[#a08060] hover:text-[#fca5a5]"
                                title="Desmarcar entrega"
                              >
                                <i className="ph-bold ph-arrow-counter-clockwise text-xs"></i>
                              </button>
                            )}
                          </div>
                        ) : onGiveContainerItem ? (
                          <button
                            type="button"
                            onClick={() => onGiveContainerItem(it)}
                            className="px-2.5 py-1 rounded-lg bg-[#1a5c2a] hover:bg-[#134520] border border-[#4ade80]/45 text-[#dcfce7] text-[10.5px] font-bold inline-flex items-center gap-1 flex-shrink-0 transition-colors"
                            title="Entregar este objeto a un jugador o al grupo"
                          >
                            <i className="ph-bold ph-gift text-xs"></i>
                            <span>Entregar</span>
                          </button>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Request check block for Object / Trap pins */}
          {pin.kind === 'object' && onSendCheckRequest && players.length > 0 && (
            <div className="p-2.5 rounded-xl bg-[#0c2d42]/45 border border-[#38bdf8]/35 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#7dd3fc] inline-flex items-center gap-1">
                  <i className="ph-bold ph-dice-twenty text-xs"></i>
                  Pedir tirada a jugadores
                </span>
                <span className="text-[9.5px] text-[#bae6fd]/80">La CD permanece oculta</span>
              </div>
              <div className="flex items-center gap-1.5">
                <select
                  value={reqSkill}
                  onChange={e => setReqSkill(e.target.value)}
                  className="flex-1 min-w-0 text-[11px] font-semibold bg-[#120b05]/90 border border-[#38bdf8]/40 rounded-lg px-2 py-1 text-[#e0f2fe] focus:outline-none focus:border-[#38bdf8]"
                >
                  {DND_CHECK_GROUPS.map(group => (
                    <optgroup key={group.label} label={group.label} className="bg-[#1c120a] text-[#7dd3fc]">
                      {group.options.map(opt => (
                        <option key={opt.value} value={opt.value} className="bg-[#1c120a] text-[#f2e0b6]">
                          {opt.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <label className="inline-flex items-center gap-1 text-[10px] font-bold text-[#7dd3fc] flex-shrink-0">
                  CD
                  <input
                    type="number"
                    min={1}
                    max={35}
                    value={reqDc}
                    onChange={e => setReqDc(e.target.value)}
                    className="w-12 text-center text-[11px] font-bold bg-[#120b05]/90 border border-[#38bdf8]/40 rounded-lg px-1 py-1 text-[#e0f2fe] focus:outline-none focus:border-[#38bdf8]"
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setReqPlayerIds([])}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${
                    allReqSelected
                      ? 'bg-[#38bdf8] text-[#082f49] border-[#7dd3fc]'
                      : 'bg-[#120b05]/80 text-[#bae6fd] border-[#38bdf8]/35 hover:bg-[#0c4a6e]'
                  }`}
                >
                  Todos ({players.length})
                </button>
                {players.map(p => {
                  const active = reqPlayerIds.includes(p.id);
                  const mod = getCheckModifierDetails(p, reqSkill).totalMod;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleReqPlayer(p.id)}
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border inline-flex items-center gap-1 transition-colors ${
                        active
                          ? 'bg-[#38bdf8] text-[#082f49] border-[#7dd3fc]'
                          : 'bg-[#120b05]/80 text-[#e0f2fe] border-[#38bdf8]/30 hover:bg-[#0c4a6e]/60'
                      }`}
                    >
                      <span>{p.name}</span>
                      <span className={`text-[9px] font-mono ${active ? 'text-[#082f49]/80' : 'text-[#7dd3fc]'}`}>
                        ({formatMod(mod)})
                      </span>
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#0a1924] border border-[#38bdf8]/25">
                <button
                  type="button"
                  onClick={() => setReqPrivate(false)}
                  className={`py-1 rounded-md text-[10px] font-bold inline-flex items-center justify-center gap-1 ${
                    !reqPrivate ? 'bg-[#1a3a6b] text-[#e0f2fe]' : 'text-[#7dd3fc]/75 hover:text-[#e0f2fe]'
                  }`}
                >
                  <i className="ph-bold ph-globe text-xs"></i>
                  <span>Pública</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReqPrivate(true)}
                  className={`py-1 rounded-md text-[10px] font-bold inline-flex items-center justify-center gap-1 ${
                    reqPrivate ? 'bg-[#6b21a8] text-[#f3e8ff]' : 'text-[#c084fc]/75 hover:text-[#f3e8ff]'
                  }`}
                >
                  <i className="ph-bold ph-lock-simple text-xs"></i>
                  <span>Privada</span>
                </button>
              </div>
              {effectCount > 0 && (
                <label className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-[#0a1924]/80 border border-[#38bdf8]/25 cursor-pointer select-none">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-bold text-[#e0f2fe]">
                    <input
                      type="checkbox"
                      checked={reqAutoExec}
                      onChange={e => setReqAutoExec(e.target.checked)}
                      className="accent-[#38bdf8] w-3 h-3"
                    />
                    <span>Ejecutar consecuencias automáticamente</span>
                  </span>
                  <span className="text-[9px] font-bold text-[#7dd3fc]">
                    {(pin.onSuccess?.length || 0)} éxito · {(pin.onFailure?.length || 0)} fallo
                  </span>
                </label>
              )}
              <button
                type="button"
                onClick={handleSendCheck}
                className="w-full py-1.5 px-3 rounded-lg bg-[#0284c7] hover:bg-[#0369a1] text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 shadow transition-colors"
              >
                <i className="ph-bold ph-paper-plane-tilt text-xs"></i>
                <span>
                  {reqPrivate
                    ? (allReqSelected ? 'Pedir tirada privada a todos' : `Pedir tirada privada (${reqPlayerIds.length})`)
                    : (allReqSelected ? 'Solicitar tirada pública a todos' : `Solicitar tirada pública (${reqPlayerIds.length})`)}
                </span>
              </button>
            </div>
          )}

          {onUpdateVisibleTo && (
            <div className="space-y-1.5">
              <VisibilitySelector
                visibleTo={visibleTo}
                players={players}
                onChange={next => onUpdateVisibleTo(pin.id, next)}
              />
              {isUnderFog && visibleTo.length > 0 && (
                <div className="px-2.5 py-1.5 rounded-lg bg-[#78350f]/40 border border-[#f59e0b]/45 text-[10px] font-bold text-[#fde68a] flex items-center gap-1.5">
                  <i className="ph-bold ph-cloud-fog text-xs text-[#fbbf24] flex-shrink-0"></i>
                  <span>Bajo niebla de guerra (los PJ lo verán al despejar la niebla)</span>
                </div>
              )}
            </div>
          )}

          {/* Journal sharing recipient picker */}
          {onSendToJournal && (
            <div className="p-2.5 rounded-xl bg-[#2a1c10]/65 border border-[#d4a84b]/35 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] uppercase font-bold tracking-wider text-[#f2d08b] inline-flex items-center gap-1">
                  <i className="ph-bold ph-device-mobile text-xs text-[#d4a84b]"></i>
                  Diario de jugadores (Celulares)
                </span>
                {inJournal && (
                  <span className="text-[9.5px] font-bold text-[#fbbf24]">Publicado</span>
                )}
              </div>
              {players.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  <button
                    type="button"
                    onClick={() => setSelectedJournalIds([])}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${
                      selectedJournalIds.length === 0
                        ? 'bg-[#d4a84b] text-[#1a0e05] border-[#f2d08b]'
                        : 'bg-[#1c120a] text-[#c9a96e] border-[#8b6914]/35 hover:bg-[#3d2512]'
                    }`}
                  >
                    Todos
                  </button>
                  {players.map(p => {
                    const active = selectedJournalIds.includes(p.id);
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => toggleJournalTarget(p.id)}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition-colors ${
                          active
                            ? 'bg-[#5c3317] text-[#fef3c7] border-[#f59e0b]/70'
                            : 'bg-[#1c120a] text-[#c9a96e] border-[#8b6914]/35 hover:bg-[#3d2512]'
                        }`}
                      >
                        {p.name}
                      </button>
                    );
                  })}
                </div>
              )}
              <button
                type="button"
                onClick={() => onSendToJournal(pin, selectedJournalIds)}
                className={`w-full py-1.5 px-2.5 rounded-lg border text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  inJournal
                    ? 'bg-[#78350f]/80 hover:bg-[#92400e] border-[#f59e0b]/60 text-[#fef3c7]'
                    : 'bg-[#5c3317] hover:bg-[#7c431d] border-[#d4a84b]/55 text-[#f2d08b]'
                }`}
              >
                <i className={`ph-bold ${inJournal ? 'ph-check-circle text-[#fbbf24]' : 'ph-book-open-text'} text-xs`}></i>
                <span>
                  {inJournal
                    ? 'En Diario (Celulares) · Clic para actualizar o quitar'
                    : 'Enviar al Diario (Celulares)'}
                </span>
              </button>
            </div>
          )}

          <div className="flex items-center gap-1.5 flex-wrap pt-1">
            <button
              type="button"
              onClick={() => onToggleTriggered?.(pin.id)}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-colors ${
                pin.triggered
                  ? 'bg-[#14532d]/80 border-[#4ade80]/55 text-[#dcfce7]'
                  : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#8b6914]/45 text-[#f2e0b6]'
              }`}
            >
              <i className={`ph-bold ${pin.triggered ? 'ph-check-circle text-[#4ade80]' : 'ph-circle'} text-xs`}></i>
              <span>{pin.triggered ? (pin.deliveredTo ? `Entregado a ${pin.deliveredTo}` : 'Completado') : 'Marcar usado'}</span>
            </button>

            {pin.description && onSendToChat && (
              <button
                type="button"
                onClick={() => {
                  onSendToChat(pin);
                  onClose();
                }}
                title="Publicar esta descripción en el Chat / Registro para todos los jugadores"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1a3a6b] hover:bg-[#1e4b8a] border border-[#38bdf8]/45 text-[#e0f2fe] text-[11px] font-bold transition-colors"
              >
                <i className="ph-bold ph-chat-circle-text text-xs"></i>
                <span>Al Chat</span>
              </button>
            )}

            {onGiveItem && (
              <button
                type="button"
                onClick={onGiveItem}
                title="Entregar este objeto encontrado al inventario de un jugador"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1a5c2a] hover:bg-[#134520] border border-[#4ade80]/45 text-[#dcfce7] text-[11px] font-bold transition-colors"
              >
                <i className="ph-bold ph-gift text-xs"></i>
                <span>Entregar a PJ</span>
              </button>
            )}

            {onOpenResource && (
              <button
                type="button"
                onClick={onOpenResource}
                title="Abrir ficha completa del recurso o compartir a celulares"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/45 text-[#f2d08b] text-[11px] font-bold transition-colors"
              >
                <i className="ph-bold ph-paper-plane-tilt text-xs"></i>
                <span>Celulares</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onEdit?.(pin)}
              title="Editar este marcador"
              className="p-1.5 rounded-lg bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#8b6914]/40 text-[#d4a84b]"
            >
              <i className="ph-bold ph-pencil-simple text-xs"></i>
            </button>

            {onRemovePin && (
              <button
                type="button"
                onClick={() => onRemovePin(pin.id)}
                title="Quitar este marcador de la escena"
                className="p-1.5 rounded-lg bg-[#2c1a0e] hover:bg-[#7a1c1c] border border-[#8b6914]/40 text-[#a08060] hover:text-white transition-colors"
              >
                <i className="ph-bold ph-trash text-xs"></i>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

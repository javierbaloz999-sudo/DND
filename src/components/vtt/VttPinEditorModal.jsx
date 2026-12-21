import { useState } from 'react';
import { CLUE_CATEGORIES } from '../../utils/journalUtils.js';
import { ItemRpgIcon } from '../../utils/itemIcons.jsx';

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
  { id: 'object', label: 'Objeto / Trampa', icon: 'ph-package',     color: '#f59e0b', desc: 'Cofre, trampa, mecanismo o pista con CD opcional' },
  { id: 'note',   label: 'Nota Narrativa',  icon: 'ph-scroll',      color: '#c084fc', desc: 'Texto para leer en voz alta o recordatorio del DM' },
];

export const PIN_KIND_MAP = Object.fromEntries(PIN_KINDS.map(k => [k.id, k]));

export const PIN_ICON_CHOICES = [
  { icon: 'ph-door-open',         label: 'Puerta' },
  { icon: 'ph-house-line',        label: 'Casa / Taberna' },
  { icon: 'ph-stairs',            label: 'Escaleras' },
  { icon: 'ph-castle-turret',     label: 'Fortaleza' },
  { icon: 'ph-compass',           label: 'Viaje / Camino' },
  { icon: 'ph-package',           label: 'Cofre / Objeto' },
  { icon: 'ph-warning',           label: 'Trampa / Peligro' },
  { icon: 'ph-key',               label: 'Secreto / Llave' },
  { icon: 'ph-magnifying-glass',  label: 'Pista' },
  { icon: 'ph-scroll',            label: 'Nota / Carta' },
];

/**
 * Modal de edición/creación de un Marcador Interactivo (Portal, Objeto/Trampa o Nota DM)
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
  const [icon, setIcon] = useState(pin?.icon || (pin?.kind === 'object' ? 'ph-package' : pin?.kind === 'note' ? 'ph-scroll' : 'ph-door-open'));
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
  const [description, setDescription] = useState(pin?.description || '');
  const [dcCheck, setDcCheck] = useState(pin?.dcCheck || '');
  const [quest, setQuest] = useState(pin?.quest || '');
  const [category, setCategory] = useState(pin?.category || 'clue');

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

  const handleKindChange = (nextKind) => {
    setKind(nextKind);
    if (nextKind === 'portal') setIcon('ph-door-open');
    else if (nextKind === 'object') setIcon('ph-package');
    else if (nextKind === 'note') setIcon('ph-scroll');
  };

  const buildPayload = () => ({
    ...pin,
    kind,
    label: label.trim() || (kind === 'portal' ? (targetMap?.title || 'Ir a escena') : kind === 'object' ? 'Objeto interactivo' : 'Nota del DM'),
    icon,
    targetMapId: kind === 'portal' ? targetMapId : '',
    spawnX: kind === 'portal' ? spawnX : 0.5,
    spawnY: kind === 'portal' ? spawnY : 0.5,
    autoMovePlayers: kind === 'portal' ? autoMovePlayers : false,
    autoProjectPlayers: kind === 'portal' ? autoProjectPlayers : false,
    createReturnPortal: kind === 'portal' ? createReturnPortal : false,
    description: description.trim(),
    dcCheck: dcCheck.trim(),
    quest: kind !== 'portal' ? quest.trim() : '',
    category: kind !== 'portal' ? category : 'clue',
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (kind === 'portal' && !targetMapId) return;
    onSave(buildPayload());
  };

  return (
    <div
      className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={e => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl bg-[#1c120a] border-2 border-[#d4a84b]/70 text-[#f2e0b6] shadow-2xl overflow-hidden"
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

        <div className="p-4 space-y-3 max-h-[75vh] overflow-y-auto custom-scrollbar text-xs">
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
                <i className={`ph-bold ${k.icon} text-base`} style={{ color: k.color }}></i>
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

          {/* Icon picker */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#c9a96e] mb-1">
              Ícono en el mapa
            </label>
            <div className="grid grid-cols-5 gap-1">
              {PIN_ICON_CHOICES.map(ic => (
                <button
                  key={ic.icon}
                  type="button"
                  onClick={() => setIcon(ic.icon)}
                  title={ic.label}
                  className={`py-1.5 rounded-lg border flex items-center justify-center transition-colors ${
                    icon === ic.icon
                      ? 'bg-[#d4a84b] text-[#1a0e05] border-[#f2d08b]'
                      : 'bg-[#24170c] text-[#c9a96e] border-[#8b6914]/35 hover:bg-[#3d2512]'
                  }`}
                >
                  <i className={`ph-bold ${ic.icon} text-sm`}></i>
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
                    <option value="">— Elegir escena —</option>
                    {hasMultipleGroups ? (
                      <>
                        {sessionOtherMaps.length > 0 && (
                          <optgroup label="📋 En esta sesión" className="bg-[#1c120a] text-[#fde68a]">
                            {sessionOtherMaps.map(m => (
                              <option key={m.id} value={m.id} className="bg-[#1c120a] text-[#f2e0b6]">
                                {m.id === hubMapId ? '🏛️ ' : ''}{m.title}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {activeModOtherMaps.length > 0 && (
                          <optgroup label="📚 Otros mapas del módulo" className="bg-[#1c120a] text-[#c9a96e]">
                            {activeModOtherMaps.map(m => (
                              <option key={m.id} value={m.id} className="bg-[#1c120a] text-[#f2e0b6]">
                                {m.id === hubMapId ? '🏛️ ' : ''}{m.title}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {restOtherMaps.length > 0 && (
                          <optgroup label="🗂️ Otros módulos" className="bg-[#1c120a] text-[#a08060]">
                            {restOtherMaps.map(m => (
                              <option key={m.id} value={m.id} className="bg-[#1c120a] text-[#f2e0b6]">
                                {m.id === hubMapId ? '🏛️ ' : ''}{m.moduleName} · {m.title}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </>
                    ) : (
                      otherMaps.map(m => (
                        <option key={m.id} value={m.id} className="bg-[#1c120a] text-[#f2e0b6]">
                          {m.id === hubMapId ? '🏛️ ' : ''}{m.moduleName} · {m.title}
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
                      ? 'Crear también puerta de regreso en la escena destino'
                      : 'Crear / actualizar puerta de regreso en la escena destino'}
                  </span>
                </label>
              )}
            </div>
          )}

          {/* Object / Note fields */}
          {kind !== 'portal' && (
            <>
              {kind === 'object' && (
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#c9a96e] mb-1">
                    CD / Trampa / Tirada (opcional)
                  </label>
                  <input
                    type="text"
                    value={dcCheck}
                    onChange={e => setDcCheck(e.target.value)}
                    placeholder="Ej. Investigación CD 14 · Trampa DES CD 15 (2d6 fuego)"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#120b05] border border-[#8b6914]/50 text-xs text-[#f2e0b6] focus:outline-none focus:border-[#d4a84b]"
                  />
                </div>
              )}

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-[#c9a96e] mb-1">
                  {kind === 'note' ? 'Texto narrativo / Notas DM' : 'Descripción / Contenido / Efecto'}
                </label>
                <textarea
                  rows={4}
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder={
                    kind === 'note'
                      ? 'Lo que describes cuando los jugadores se acercan a este punto...'
                      : 'Qué encuentran al abrirlo, qué activa la trampa o qué pista contiene...'
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#120b05] border border-[#8b6914]/50 text-xs text-[#f2e0b6] focus:outline-none focus:border-[#d4a84b] resize-y"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#c9a96e] mb-1">
                    Trama / Misión (Diario BG3)
                  </label>
                  <input
                    type="text"
                    list="vtt-pin-quests-list"
                    value={quest}
                    onChange={e => setQuest(e.target.value)}
                    placeholder="Opcional (ej. Culto del Dragón)"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#120b05] border border-[#8b6914]/50 text-xs text-[#f2e0b6] focus:outline-none focus:border-[#d4a84b]"
                  />
                  <datalist id="vtt-pin-quests-list">
                    {knownQuests.map(q => <option key={q} value={q} />)}
                  </datalist>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#c9a96e] mb-1">
                    Categoría de Diario
                  </label>
                  <select
                    value={category}
                    onChange={e => setCategory(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#120b05] border border-[#8b6914]/50 text-xs font-bold text-[#f2e0b6] focus:outline-none focus:border-[#d4a84b]"
                  >
                    {CLUE_CATEGORIES.map(c => (
                      <option key={c.id} value={c.id} className="bg-[#1c120a] text-[#f2e0b6]">
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </>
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
  if (!pin) return null;
  const meta = PIN_KIND_MAP[pin.kind] || PIN_KIND_MAP.note;

  return (
    <div
      className="fixed inset-0 z-[65] bg-black/45 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={e => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl bg-[#1c120a] border-2 border-[#d4a84b]/70 text-[#f2e0b6] shadow-2xl overflow-hidden"
      >
        <div className="px-4 py-3 bg-[#2a1c10] border-b border-[#8b6914]/45 flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 border border-white/15"
              style={{ backgroundColor: `${meta.color}25`, color: meta.color }}
            >
              <i className={`ph-bold ${pin.icon || meta.icon} text-base`}></i>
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

        <div className="p-4 space-y-3 text-xs">
          {pin.dcCheck && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#4a1c6b]/45 border border-[#c084fc]/45 text-[#f3e8ff] font-bold text-[11px]">
              <i className="ph-bold ph-dice-twenty text-xs text-[#c084fc]"></i>
              <span>{pin.dcCheck}</span>
            </div>
          )}

          {pin.description && !containerItems ? (
            <p className="text-xs text-[#f2e0b6] whitespace-pre-wrap leading-relaxed bg-[#120b05]/70 border border-[#8b6914]/30 rounded-xl p-3">
              {pin.description}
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

            {onSendToJournal && (
              <button
                type="button"
                onClick={() => onSendToJournal(pin)}
                title={inJournal ? 'Quitar esta entrada del Diario BG3 de los jugadores' : 'Enviar esta pista/descubrimiento al Diario BG3 de todos los jugadores'}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-colors ${
                  inJournal
                    ? 'bg-[#78350f]/80 border-[#f59e0b]/60 text-[#fef3c7]'
                    : 'bg-[#5c3317] hover:bg-[#7c431d] border-[#d4a84b]/55 text-[#f2d08b]'
                }`}
              >
                <i className={`ph-bold ${inJournal ? 'ph-check-circle text-[#fbbf24]' : 'ph-book-open-text'} text-xs`}></i>
                <span>{inJournal ? 'En Diario' : 'Al Diario'}</span>
              </button>
            )}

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

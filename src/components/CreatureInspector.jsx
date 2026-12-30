import { useState, useEffect, useRef, lazy, Suspense } from 'react';
import {
  TYPE_STYLES,
  DAMAGE_TYPES,
  DAMAGE_TYPE_STYLES,
  SKILLS,
  CLASS_SKILL_POOL,
} from '../constants/index.js';
import { getTypeIcon } from '../utils/index.jsx';
import { DamageTypeIcon } from './RpgStatusIcons.jsx';
import { getClassIconUrl } from '../icons/index.js';
import {
  saveCreatureToCompendium,
  loadModuleCompendiums,
  saveCreatureToModule,
  getLastCompendiumDest,
} from '../utils/customMonsters.js';
import ExpandableDetails from './ExpandableDetails.jsx';
import { getSpecialFacetBadges, SpecialEmblem } from './CustomMechanicsPanel.jsx';
import HealthOrb from './HealthOrb.jsx';
import TokenAvatar from './TokenAvatar.jsx';
import { rollDice } from '../utils/dice.js';

const TokenEditorModal = lazy(() => import('./TokenEditorModal.jsx'));
const CharacterSheetExportModal = lazy(() => import('./CharacterSheetExportModal.jsx'));

const MONSTER_TYPE_OPTIONS = [
  { key: '',            label: 'Sin tipo' },
  { key: 'aberration',  label: 'Aberración' },
  { key: 'beast',       label: 'Bestia' },
  { key: 'celestial',   label: 'Celestial' },
  { key: 'construct',   label: 'Constructo' },
  { key: 'dragon',      label: 'Dragón' },
  { key: 'elemental',   label: 'Elemental' },
  { key: 'fae',         label: 'Hada' },
  { key: 'fiend',       label: 'Demonio' },
  { key: 'giant',       label: 'Gigante' },
  { key: 'humanoid',    label: 'Humanoide' },
  { key: 'monstrosity', label: 'Monstruo' },
  { key: 'ooze',        label: 'Cieno' },
  { key: 'plant',       label: 'Planta' },
  { key: 'undead',      label: 'No-muerto' },
];

const STAT_DEFS = [
  { key: 'str', label: 'FUE' },
  { key: 'dex', label: 'DES' },
  { key: 'con', label: 'CON' },
  { key: 'int', label: 'INT' },
  { key: 'wis', label: 'SAB' },
  { key: 'cha', label: 'CAR' },
];

const DETAIL_TABS = [
  { id: 'general',  label: 'General',  icon: 'ph-identification-card' },
  { id: 'combate',  label: 'Combate',  icon: 'ph-sword'               },
  { id: 'magia',    label: 'Magia',    icon: 'ph-magic-wand'          },
  { id: 'clase',    label: 'Clase',    icon: 'ph-shield-star'         },
  { id: 'perfil',   label: 'Perfil',   icon: 'ph-user'                },
  { id: 'diario',   label: 'Diario',   icon: 'ph-book-open-text'      },
];

const TYPE_LABELS = {
  player:  'Personaje Jugador',
  enemy:   'Enemigo',
  neutral: 'PNJ / Aliado',
  boss:    'Jefe',
};

const TYPE_HEADER_BG = {
  player:  'bg-gradient-to-r from-[#1a3a6b]/15 via-[#f2e8d5] to-[#e8d4a8]/60',
  enemy:   'bg-gradient-to-r from-[#7a1c1c]/15 via-[#f2e8d5] to-[#e8d4a8]/60',
  neutral: 'bg-gradient-to-r from-[#8b6914]/15 via-[#f2e8d5] to-[#e8d4a8]/60',
  boss:    'bg-gradient-to-r from-[#4a1c6b]/15 via-[#f2e8d5] to-[#e8d4a8]/60',
};

function ProfBonusWidget({ creature, pb, onUpdate }) {
  if (creature.type === 'player') {
    return <span className="text-xs font-mono font-bold text-[#1a3a6b]">+{pb}</span>;
  }
  return (
    <input
      type="number"
      min="0"
      max="9"
      value={pb}
      onChange={e => {
        const parsed = parseInt(e.target.value, 10);
        onUpdate(creature.id, { profBonus: Number.isNaN(parsed) ? 0 : Math.max(0, Math.min(9, parsed)) });
      }}
      className="w-8 h-5 text-center font-bold bg-[#faf4e8] border border-[#8b6914]/35 rounded text-xs focus:border-[#1a3a6b] focus:outline-none focus:bg-white transition-colors text-[#1a3a6b] font-mono"
      title="Bono de Competencia"
    />
  );
}

export default function CreatureInspector({
  creature,
  activeTab,
  onTabChange,
  onClose,
  isTurn,
  fullWidth = false,
  viewMode,
  onUpdate,
  onToggleResistance,
  onToggleImmunity,
  onToggleVulnerability,
  onToggleArmorProf,
  onToggleWeaponProf,
  onUpdateStat,
  onUpdateWeapon,
  onAddWeapon,
  onRemoveWeapon,
  onAddSpell,
  onAddSpells,
  onRemoveSpell,
  onSetCharacterClass,
  onSetCreatureLevel,
  onUpdateClassResource,
  onUpdateClassResourceMax,
  onSyncClassResources,
  onCleanEmptyWeapons,
  allCreatures = [],
  defaultSessionLabel = '',
  onSummonCompanion = null,
  onDismissCompanion = null,
  onSetConditionDuration,
  onApplyRest,
  onToggleSavingThrowProf,
  onToggleSkillProf,
  onAddItem,
  onRemoveItem,
  onUpdateItem,
  onAddNote,
  onRemoveNote,
  onUpdateNote,
}) {
  const [statsOpen, setStatsOpen] = useState(true);
  const [skillsExpanded, setSkillsExpanded] = useState(false);
  const [compendiumFeedback, setCompendiumFeedback] = useState(null);
  const [saveMenuOpen, setSaveMenuOpen] = useState(false);
  const [saveScope, setSaveScope] = useState('general'); // 'general' | 'module'
  const [modules, setModules] = useState([]);
  const [selectedModuleId, setSelectedModuleId] = useState('');
  const [creatingNewMod, setCreatingNewMod] = useState(false);
  const [newModuleName, setNewModuleName] = useState('');
  const [tokenEditorOpen, setTokenEditorOpen] = useState(false);
  const [exportSheetOpen, setExportSheetOpen] = useState(false);
  const feedbackTimerRef = useRef(null);
  const savePopoverRef = useRef(null);

  useEffect(() => {
    setCompendiumFeedback(null);
    setSaveMenuOpen(false);
    return () => {
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    };
  }, [creature?.id]);

  // Close save popover on outside click or Escape
  useEffect(() => {
    if (!saveMenuOpen) return;
    const onDocClick = (e) => {
      if (savePopoverRef.current && !savePopoverRef.current.contains(e.target)) {
        setSaveMenuOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === 'Escape') setSaveMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [saveMenuOpen]);

  if (!creature) return null;

  const isPrepMode = viewMode === 'module';

  const openSaveMenu = () => {
    const loaded = loadModuleCompendiums();
    const last = getLastCompendiumDest();
    setModules(loaded);
    setNewModuleName('');
    setCreatingNewMod(loaded.length === 0);
    if (last.scope === 'module' && loaded.some(m => m.id === last.moduleId)) {
      setSaveScope('module');
      setSelectedModuleId(last.moduleId);
    } else if (last.scope === 'module' && loaded.length > 0) {
      setSaveScope('module');
      setSelectedModuleId(loaded[0].id);
    } else {
      setSaveScope('general');
      setSelectedModuleId(loaded[0]?.id || '');
    }
    setSaveMenuOpen(o => !o);
  };

  const showFeedback = (msg) => {
    setCompendiumFeedback(msg);
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = setTimeout(() => setCompendiumFeedback(null), 2600);
  };

  const handleConfirmSave = (e) => {
    e.preventDefault();
    if (saveScope === 'general') {
      const { updated } = saveCreatureToCompendium(creature);
      setSaveMenuOpen(false);
      showFeedback(updated ? 'Actualizado en General' : 'Guardado en General');
      return;
    }

    const useNew = creatingNewMod || modules.length === 0;
    const res = useNew
      ? saveCreatureToModule(creature, null, newModuleName)
      : saveCreatureToModule(creature, selectedModuleId);

    if (!res) return;
    setSaveMenuOpen(false);
    setCreatingNewMod(false);
    setNewModuleName('');
    showFeedback(res.updated ? `Actualizado en "${res.moduleName}"` : `Guardado en "${res.moduleName}"`);
  };

  const ts = TYPE_STYLES[creature.type] || TYPE_STYLES.enemy;
  const headerBg = TYPE_HEADER_BG[creature.type] || TYPE_HEADER_BG.enemy;
  const hpPct = creature.maxHp > 0 ? (creature.currentHp / creature.maxHp) * 100 : 0;
  const isDead = creature.currentHp <= 0;
  const hpGradCls = hpPct > 75 ? 'hp-high' : hpPct > 50 ? 'hp-mid' : hpPct > 25 ? 'hp-low' : 'hp-crit';

  const pb = creature.profBonus || 2;
  const classPool = CLASS_SKILL_POOL[creature.characterClass] || [];

  const wisVal = parseInt(creature.stats?.wis, 10);
  const wisMod = Number.isNaN(wisVal) ? 0 : Math.floor((wisVal - 10) / 2);
  const passivePerception = Number.isNaN(wisVal)
    ? null
    : 10 + wisMod + (creature.skillProfs?.percepcion ? pb : 0);

  const resolvedSubclass = creature.characterSubclass || creature.subclass || '';
  const classIconUrl = creature.characterClass ? getClassIconUrl(creature.characterClass) : null;
  const specialBadges = getSpecialFacetBadges(creature);
  const monsterTypeLabel = MONSTER_TYPE_OPTIONS.find(m => m.key === creature.monsterType)?.label || creature.monsterType || '';
  const subtitleParts = [];
  if (!creature.characterClass) {
    subtitleParts.push(TYPE_LABELS[creature.type] || 'Criatura');
    if (monsterTypeLabel) subtitleParts.push(monsterTypeLabel);
  }

  const hasAnyRiv =
    (creature.resistances?.length || 0) > 0 ||
    (creature.immunities?.length || 0) > 0 ||
    (creature.vulnerabilities?.length || 0) > 0;

  return (
    <aside
      className={`inspector-panel rounded-xl shadow-2xl flex flex-col overflow-hidden border-l-4 ${ts.borderL} ${
        fullWidth
          ? 'w-full h-full min-h-0 flex-1'
          : 'w-full lg:w-[46%] xl:w-[45%] lg:min-w-[400px] lg:max-w-[700px] flex-shrink-0'
      }`}
      aria-label={`Inspector de ${creature.name}`}
    >
      {/* ── Sticky Inspector Header ── */}
      <div className={`${headerBg} border-b border-[#8b6914]/35 px-4 pt-3 pb-2.5 flex-shrink-0`}>
        {/* Row 1: Identity + Save to Compendium (prep) + Close */}
        <div className="flex items-start justify-between gap-2 mb-2">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-shrink-0">
              <button
                type="button"
                onClick={() => setTokenEditorOpen(true)}
                title={creature.token ? 'Editar peana / cambiar color de contorno' : 'Añadir peana / retrato'}
                aria-label={creature.token ? `Editar peana de ${creature.name}` : `Añadir peana a ${creature.name}`}
                className="relative group/token flex-shrink-0 rounded-full focus:outline-none focus:ring-2 focus:ring-[#8b6914]"
              >
                {creature.token ? (
                  <>
                    <TokenAvatar
                      token={creature.token}
                      tokenFrame={creature.tokenFrame || 'auto'}
                      tokenMode={creature.tokenMode || 'circle'}
                      creatureType={creature.type}
                      name={creature.name}
                      size="lg"
                      isTurn={isTurn}
                      isDead={isDead}
                    />
                    <span
                      className={`absolute inset-0 bg-[#2c1a0e]/55 opacity-0 group-hover/token:opacity-100 transition-opacity flex flex-col items-center justify-center text-[#f2e0b6] z-[2] ${
                        ['square', 'rect', 'wide'].includes(creature.tokenMode) ? 'rounded-lg' : 'rounded-full'
                      }`}
                    >
                      <i className="ph-bold ph-camera text-base"></i>
                      <span className="text-[9px] font-bold uppercase tracking-wider">Peana</span>
                    </span>
                  </>
                ) : (
                  <div className="w-12 h-12 rounded-full bg-[#faf4e8]/85 border-2 border-dashed border-[#8b6914]/45 group-hover/token:border-[#8b6914] flex items-center justify-center transition-colors relative">
                    <span className="group-hover/token:opacity-20 transition-opacity">
                      {getTypeIcon(creature.type, creature.characterClass, creature.monsterType)}
                    </span>
                    <span className="absolute inset-0 rounded-full opacity-0 group-hover/token:opacity-100 transition-opacity flex flex-col items-center justify-center text-[#5c3317]">
                      <i className="ph-bold ph-camera-plus text-sm"></i>
                      <span className="text-[8px] font-bold uppercase">Peana</span>
                    </span>
                  </div>
                )}
              </button>
              {specialBadges.length > 0 && (
                <div className="flex items-center gap-1 self-end mb-0.5 flex-wrap max-w-[116px]">
                  {specialBadges.map(badge => (
                    <button
                      key={badge.id}
                      type="button"
                      onClick={() => onTabChange('especial')}
                      title={`${badge.title ? `${badge.title} · ` : ''}${badge.category.label} — clic para abrir Especial`}
                      className="flex-shrink-0 hover:scale-110 transition-transform focus:outline-none rounded-full"
                    >
                      <SpecialEmblem badge={badge} size={specialBadges.length > 2 ? 'md' : 'lg'} />
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                {isPrepMode ? (
                  <div className="flex items-center gap-1 flex-1 min-w-[10rem]">
                    <input
                      type="text"
                      value={creature.name}
                      onChange={e => onUpdate(creature.id, { name: e.target.value })}
                      placeholder="Nombre de la criatura..."
                      aria-label="Editar nombre de la criatura"
                      className="font-cinzel font-bold text-base leading-tight text-[#2c1a0e] bg-[#faf4e8]/75 hover:bg-[#faf4e8] focus:bg-white border border-[#8b6914]/35 focus:border-[#8b6914] rounded px-2 py-0.5 w-full focus:outline-none focus:ring-1 focus:ring-[#8b6914]"
                    />
                  </div>
                ) : (
                  <h2 className={`font-cinzel font-bold text-base leading-tight break-words ${isDead ? 'line-through text-[#8a6d50]' : 'text-[#2c1a0e]'}`}>
                    {creature.name}
                  </h2>
                )}
                {isTurn && !isPrepMode && (
                  <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#faf4e8] border ${ts.border} ${ts.text}`}>
                    Turno actual
                  </span>
                )}
              </div>
              {/* Class / Subclass / Level (always visible, prominent for PCs) */}
              {creature.characterClass ? (
                <div className="flex items-center gap-1 flex-wrap mt-1">
                    <button
                      type="button"
                      onClick={() => onTabChange('clase')}
                      title="Ver o editar clase, subclase y nivel"
                      className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#1a3a6b]/12 hover:bg-[#1a3a6b]/20 text-[#1a3a6b] border border-[#1a3a6b]/30 transition-colors"
                    >
                      {classIconUrl ? (
                        <img
                          src={classIconUrl}
                          alt={creature.characterClass}
                          className="w-3.5 h-3.5 flex-shrink-0 svg-ink-player"
                        />
                      ) : (
                        <i className="ph-bold ph-shield-star text-[10px]"></i>
                      )}
                      <span>{creature.characterClass}</span>
                    </button>
                  {resolvedSubclass && (
                    <button
                      type="button"
                      onClick={() => onTabChange('clase')}
                      title="Subclase (clic para ir a Clase)"
                      className="inline-flex items-center text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#4a1c6b]/10 hover:bg-[#4a1c6b]/18 text-[#4a1c6b] border border-[#4a1c6b]/25 transition-colors max-w-[14rem] truncate"
                    >
                      {resolvedSubclass}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onTabChange('clase')}
                    title="Nivel (clic para cambiar en pestaña Clase)"
                    className="inline-flex items-center text-[11px] font-cinzel font-black px-2 py-0.5 rounded-full bg-[#8b6914]/15 hover:bg-[#8b6914]/25 text-[#5c3317] border border-[#8b6914]/35 transition-colors"
                  >
                    Nv. {creature.characterLevel || 1}
                  </button>
                  {creature.cr && (
                    <span className="text-[10px] font-bold text-[#6b4c2a] ml-0.5">· CR {creature.cr}</span>
                  )}
                  {specialBadges.filter(b => b.title).map(badge => (
                    <button
                      key={badge.id}
                      type="button"
                      onClick={() => onTabChange('especial')}
                      title={`${badge.title} (${badge.category.label}) — clic para ver todas sus mecánicas`}
                      className="inline-flex items-center text-[11px] font-cinzel font-bold px-2 py-0.5 rounded-full border transition-all hover:brightness-95 max-w-[13rem]"
                      style={{
                        color: badge.category.color,
                        backgroundColor: badge.category.bg,
                        borderColor: badge.category.border,
                      }}
                    >
                      <span className="truncate">{badge.title}</span>
                    </button>
                  ))}
                </div>
              ) : creature.type === 'player' ? (
                <div className="flex items-center gap-1.5 flex-wrap mt-1">
                  <button
                    type="button"
                    onClick={() => onTabChange('clase')}
                    className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#6b4c2a] border border-dashed border-[#8b6914]/45 transition-colors"
                  >
                    <i className="ph-bold ph-plus text-[9px]"></i>
                    Asignar clase · Nv. {creature.characterLevel || 1}
                  </button>
                  {specialBadges.filter(b => b.title).map(badge => (
                    <button
                      key={badge.id}
                      type="button"
                      onClick={() => onTabChange('especial')}
                      title={`${badge.title} (${badge.category.label}) — clic para ver todas sus mecánicas`}
                      className="inline-flex items-center text-[11px] font-cinzel font-bold px-2 py-0.5 rounded-full border transition-all hover:brightness-95 max-w-[13rem]"
                      style={{
                        color: badge.category.color,
                        backgroundColor: badge.category.bg,
                        borderColor: badge.category.border,
                      }}
                    >
                      <span className="truncate">{badge.title}</span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                  <p className="text-[11px] text-[#6b4c2a] font-medium truncate">
                    {subtitleParts.join(' · ')}{creature.cr ? ` · CR ${creature.cr}` : ''}
                  </p>
                  {isPrepMode && (
                    <button
                      type="button"
                      onClick={() => onTabChange('clase')}
                      title="Asignar clase, subclase y nivel a esta criatura"
                      className="inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0 rounded-full bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#6b4c2a] border border-dashed border-[#8b6914]/45 transition-colors"
                    >
                      <i className="ph-bold ph-plus text-[8px]"></i>
                      Clase
                    </button>
                  )}
                  {specialBadges.filter(b => b.title).map(badge => (
                    <button
                      key={badge.id}
                      type="button"
                      onClick={() => onTabChange('especial')}
                      title={`${badge.title} (${badge.category.label}) — clic para ver todas sus mecánicas`}
                      className="inline-flex items-center text-[10px] font-cinzel font-bold px-2 py-0.5 rounded-full border transition-all hover:brightness-95 max-w-[13rem]"
                      style={{
                        color: badge.category.color,
                        backgroundColor: badge.category.bg,
                        borderColor: badge.category.border,
                      }}
                    >
                      <span className="truncate">{badge.title}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1 flex-shrink-0 relative" ref={savePopoverRef}>
            {isPrepMode && creature.type !== 'player' && (
              <>
                <button
                  type="button"
                  onClick={openSaveMenu}
                  title="Guardar esta criatura en el Compendio General o en una carpeta de Módulo"
                  className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg border transition-all ${
                    compendiumFeedback
                      ? 'bg-[#1a5c2a] text-[#f2e0b6] border-[#1a5c2a]'
                      : saveMenuOpen
                        ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                        : 'bg-[#faf4e8] hover:bg-[#1a5c2a]/12 text-[#1a5c2a] border-[#1a5c2a]/45'
                  }`}
                >
                  <i className={`ph-bold ${compendiumFeedback ? 'ph-check-circle' : 'ph-bookmark-simple'} text-xs`}></i>
                  <span className="max-w-[11rem] truncate">{compendiumFeedback || 'Guardar en Compendio'}</span>
                  {!compendiumFeedback && (
                    <i className={`ph-bold ${saveMenuOpen ? 'ph-caret-up' : 'ph-caret-down'} text-[10px]`}></i>
                  )}
                </button>

                {saveMenuOpen && (
                  <form
                    onSubmit={handleConfirmSave}
                    className="absolute right-0 top-full mt-1.5 z-40 w-72 bg-[#f0e6cc] border border-[#8b6914] rounded-xl shadow-2xl p-3 flex flex-col gap-2.5"
                  >
                    <div className="text-[11px] font-cinzel font-bold text-[#2c1a0e] flex items-center gap-1.5">
                      <i className="ph-bold ph-folders text-[#8b6914] text-sm"></i>
                      ¿Dónde guardar &quot;{creature.name}&quot;?
                    </div>

                    {/* Destination scope toggle */}
                    <div className="grid grid-cols-2 gap-1 bg-[#e8d4a8]/70 p-0.5 rounded-lg border border-[#8b6914]/30">
                      <button
                        type="button"
                        onClick={() => setSaveScope('general')}
                        className={`text-[11px] font-bold py-1 px-2 rounded-md transition-colors ${
                          saveScope === 'general'
                            ? 'bg-[#3d2512] text-[#f2e0b6]'
                            : 'text-[#5c3317] hover:text-[#2c1a0e]'
                        }`}
                      >
                        General
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const loaded = loadModuleCompendiums();
                          setModules(loaded);
                          setSaveScope('module');
                          if (loaded.length > 0) {
                            setCreatingNewMod(false);
                            if (!loaded.some(m => m.id === selectedModuleId)) {
                              setSelectedModuleId(loaded[0].id);
                            }
                          } else {
                            setCreatingNewMod(true);
                          }
                        }}
                        className={`text-[11px] font-bold py-1 px-2 rounded-md transition-colors ${
                          saveScope === 'module'
                            ? 'bg-[#3d2512] text-[#f2e0b6]'
                            : 'text-[#5c3317] hover:text-[#2c1a0e]'
                        }`}
                      >
                        Módulo / Carpeta
                      </button>
                    </div>

                    {saveScope === 'general' ? (
                      <p className="text-[11px] text-[#6b4c2a] leading-snug">
                        Se guarda en <strong>Mis Propios</strong> y aparecerá disponible en el Bestiario General para cualquier campaña.
                      </p>
                    ) : (
                      <div className="flex flex-col gap-1.5">
                        {modules.length > 0 && (
                          <div className="flex flex-col gap-1 max-h-40 overflow-y-auto custom-scrollbar pr-0.5">
                            {modules.map(m => {
                              const isPicked = !creatingNewMod && selectedModuleId === m.id;
                              return (
                                <button
                                  key={m.id}
                                  type="button"
                                  onClick={() => {
                                    setCreatingNewMod(false);
                                    setSelectedModuleId(m.id);
                                  }}
                                  className={`w-full text-left flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-bold transition-colors ${
                                    isPicked
                                      ? 'bg-[#7a1c1c] text-[#f2e0b6] border-[#7a1c1c] shadow-sm'
                                      : 'bg-[#faf4e8] text-[#2c1a0e] border-[#8b6914]/35 hover:bg-[#e8d4a8]'
                                  }`}
                                >
                                  <span className="flex items-center gap-1.5 truncate">
                                    <i className={`ph-bold ${isPicked ? 'ph-folder-open' : 'ph-folder'} text-xs flex-shrink-0`}></i>
                                    <span className="truncate">{m.name}</span>
                                  </span>
                                  <span className={`text-[10px] px-1.5 rounded-full flex-shrink-0 ${isPicked ? 'bg-[#f2e0b6]/20 text-[#f2e0b6]' : 'bg-[#8b6914]/15 text-[#6b4c2a]'}`}>
                                    {m.monsters.length}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {creatingNewMod || modules.length === 0 ? (
                          <div className="flex flex-col gap-1 pt-0.5">
                            <input
                              type="text"
                              value={newModuleName}
                              onChange={e => setNewModuleName(e.target.value)}
                              placeholder="Nombre de nueva carpeta (ej. Acto 1)"
                              autoFocus
                              required
                              className="w-full bg-[#faf4e8] border border-[#8b6914]/45 rounded-lg px-2.5 py-1.5 text-xs text-[#2c1a0e] placeholder-[#a08060] focus:outline-none focus:bg-white focus:border-[#8b6914]"
                            />
                            {modules.length > 0 && (
                              <button
                                type="button"
                                onClick={() => { setCreatingNewMod(false); setNewModuleName(''); }}
                                className="self-start text-[10px] font-bold text-[#6b4c2a] hover:text-[#2c1a0e] underline"
                              >
                                Volver a carpetas existentes
                              </button>
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => { setCreatingNewMod(true); setNewModuleName(''); }}
                            className="self-start inline-flex items-center gap-1 text-[11px] font-bold text-[#1a5c2a] hover:underline pt-0.5"
                          >
                            <i className="ph-bold ph-folder-plus text-xs"></i>
                            Crear nueva carpeta
                          </button>
                        )}
                      </div>
                    )}

                    <div className="flex justify-end gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setSaveMenuOpen(false)}
                        className="px-2.5 py-1 text-[11px] font-bold text-[#6b4c2a] hover:text-[#2c1a0e] rounded"
                      >
                        Cancelar
                      </button>
                      <button
                        type="submit"
                        disabled={saveScope === 'module' && (creatingNewMod || modules.length === 0) && !newModuleName.trim()}
                        className="px-3 py-1 text-[11px] font-bold bg-[#1a5c2a] hover:bg-[#144720] disabled:opacity-40 text-[#f2e0b6] rounded-lg transition-colors"
                      >
                        Guardar
                      </button>
                    </div>
                  </form>
                )}
              </>
            )}

            <button
              type="button"
              onClick={() => setExportSheetOpen(true)}
              title="Exportar / imprimir hoja de personaje (PDF A4)"
              aria-label="Exportar hoja de personaje a PDF"
              className="p-1.5 text-[#5c3317] hover:text-[#2c1a0e] hover:bg-[#e0ccaa]/80 rounded-lg transition-colors flex-shrink-0"
            >
              <i className="ph-bold ph-file-pdf text-base"></i>
            </button>

            <button
              type="button"
              onClick={onClose}
              title="Cerrar panel de detalles"
              aria-label="Cerrar panel de detalles"
              className="p-1.5 text-[#6b4c2a] hover:text-[#2c1a0e] hover:bg-[#e0ccaa]/80 rounded-lg transition-colors flex-shrink-0"
            >
              <i className="ph-bold ph-x text-base"></i>
            </button>
          </div>
        </div>

        {/* Prep Mode Template Controls: Role, Monster Type, CR, Max HP */}
        {isPrepMode && (
          <div className="flex flex-wrap items-center gap-1.5 mb-2 p-2 rounded-lg bg-[#faf4e8]/75 border border-[#8b6914]/25">
            <label className="flex items-center gap-1 text-[10px] font-bold text-[#5c3317]">
              <span>Rol</span>
              <select
                value={creature.type}
                onChange={e => onUpdate(creature.id, { type: e.target.value })}
                className="bg-[#f0e6cc] border border-[#8b6914]/40 rounded px-1.5 py-0.5 text-[11px] font-bold text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
              >
                <option value="player">PJ</option>
                <option value="enemy">Enemigo</option>
                <option value="neutral">PNJ</option>
                <option value="boss">Jefe</option>
              </select>
            </label>

            {creature.type !== 'player' && (
              <>
                <label className="flex items-center gap-1 text-[10px] font-bold text-[#5c3317]">
                  <span>Tipo</span>
                  <select
                    value={creature.monsterType || ''}
                    onChange={e => onUpdate(creature.id, { monsterType: e.target.value })}
                    className="bg-[#f0e6cc] border border-[#8b6914]/40 rounded px-1.5 py-0.5 text-[11px] font-bold text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                  >
                    {MONSTER_TYPE_OPTIONS.map(opt => (
                      <option key={opt.key} value={opt.key}>{opt.label}</option>
                    ))}
                  </select>
                </label>

                <label className="flex items-center gap-1 text-[10px] font-bold text-[#5c3317]">
                  <span>CR</span>
                  <input
                    type="text"
                    value={creature.cr || ''}
                    onChange={e => onUpdate(creature.id, { cr: e.target.value })}
                    placeholder="1/4"
                    className="w-11 text-center bg-[#f0e6cc] border border-[#8b6914]/40 rounded px-1 py-0.5 text-[11px] font-mono font-bold text-[#2c1a0e] focus:outline-none focus:bg-white focus:border-[#8b6914]"
                  />
                </label>
              </>
            )}

            <label className="flex items-center gap-1 text-[10px] font-bold text-[#5c3317] ml-auto">
              <span>PV Máx</span>
              <input
                type="number"
                min="0"
                value={creature.maxHp === '' ? '' : creature.maxHp}
                onChange={e => {
                  const v = e.target.value;
                  if (v === '') { onUpdate(creature.id, { maxHp: '' }); return; }
                  const parsed = parseInt(v, 10);
                  if (!Number.isNaN(parsed)) {
                    const nextMax = Math.max(0, parsed);
                    const wasFull = creature.currentHp === creature.maxHp;
                    const nextCur = wasFull ? nextMax : Math.min(creature.currentHp, nextMax);
                    onUpdate(creature.id, { maxHp: nextMax, currentHp: nextCur });
                  }
                }}
                className="w-12 text-center bg-[#f0e6cc] border border-[#8b6914]/40 rounded px-1 py-0.5 text-[11px] font-mono font-bold text-[#2c1a0e] focus:outline-none focus:bg-white focus:border-[#8b6914]"
              />
            </label>
          </div>
        )}

        {/* Row 2: Quick vitals strip */}
        <div className="flex flex-wrap items-center gap-2 mb-2.5">
          {/* Compact Health Orb */}
          <div className="flex items-center gap-2 bg-[#faf4e8]/90 border border-[#8b6914]/35 rounded-lg px-2 py-1">
            <HealthOrb
              currentHp={creature.currentHp}
              maxHp={creature.maxHp}
              tempHp={creature.tempHp}
              size="sm"
              isTurn={isTurn && !isPrepMode}
            />
            <div className="flex items-baseline gap-1 text-xs font-cinzel font-bold leading-none">
              <span className={isDead ? 'text-[#7a1c1c]' : 'text-[#2c1a0e]'}>
                {creature.currentHp}
              </span>
              <span className="text-[#8a6d50] text-[10px]">/ {creature.maxHp}</span>
              {(creature.tempHp || 0) > 0 && (
                <span className="text-[#1a3a6b] text-[10px] ml-0.5">+{creature.tempHp}</span>
              )}
            </div>
          </div>

          {/* AC */}
          <label className="flex items-center gap-1 text-xs font-bold bg-[#faf4e8]/90 text-[#2c1a0e] px-2 py-1 rounded-lg border border-[#8b6914]/35" title="Clase de Armadura">
            <i className="ph-bold ph-shield text-sm text-[#6b4c2a]"></i>
            <span className="text-[10px] text-[#6b4c2a] uppercase">CA</span>
            <input
              type="number"
              value={creature.ac === '' ? '' : creature.ac}
              onChange={e => {
                const v = e.target.value;
                if (v === '') { onUpdate(creature.id, { ac: '' }); return; }
                const parsed = parseInt(v, 10);
                if (!Number.isNaN(parsed)) onUpdate(creature.id, { ac: Math.max(0, parsed) });
              }}
              className="w-8 text-center bg-transparent hover:bg-[#e0ccaa]/60 focus:bg-white rounded text-[#2c1a0e] text-xs font-bold focus:outline-none focus:ring-1 focus:ring-[#8b6914]"
            />
          </label>

          {/* Speed */}
          <label className="flex items-center gap-1 text-xs font-bold bg-[#faf4e8]/90 text-[#2c1a0e] px-2 py-1 rounded-lg border border-[#8b6914]/35" title="Velocidad (pies)">
            <i className="ph-bold ph-person-simple-run text-sm text-[#6b4c2a]"></i>
            <input
              type="number"
              value={creature.speed === undefined ? 30 : creature.speed}
              onChange={e => {
                const v = e.target.value;
                if (v === '') { onUpdate(creature.id, { speed: 0 }); return; }
                const parsed = parseInt(v, 10);
                if (!Number.isNaN(parsed)) onUpdate(creature.id, { speed: Math.max(0, parsed) });
              }}
              className="w-8 text-center bg-transparent hover:bg-[#e0ccaa]/60 focus:bg-white rounded text-[#2c1a0e] text-xs font-bold focus:outline-none focus:ring-1 focus:ring-[#8b6914]"
            />
            <span className="text-[10px] text-[#6b4c2a]">pies</span>
          </label>

          {/* Temp HP */}
          <label className={`flex items-center gap-1 text-xs font-bold px-2 py-1 rounded-lg border ${(creature.tempHp || 0) > 0 ? 'bg-[#1a3a6b]/10 border-[#1a3a6b]/45 text-[#1a3a6b]' : 'bg-[#faf4e8]/90 border-[#8b6914]/35 text-[#6b4c2a]'}`} title="Puntos de Golpe Temporales">
            <i className="ph-bold ph-shield-plus text-sm"></i>
            <input
              type="number"
              min="0"
              value={creature.tempHp || 0}
              onChange={e => {
                const parsed = parseInt(e.target.value, 10);
                onUpdate(creature.id, { tempHp: Number.isNaN(parsed) ? 0 : Math.max(0, parsed) });
              }}
              className="w-8 text-center bg-transparent hover:bg-[#e0ccaa]/60 focus:bg-white rounded text-xs font-bold focus:outline-none focus:ring-1 focus:ring-[#1a3a6b]"
            />
            <span className="text-[10px]">Temp</span>
          </label>

          {/* Passive Perception */}
          {passivePerception !== null && (
            <span
              className="flex items-center gap-1 text-xs font-bold bg-[#faf4e8]/90 text-[#5c3317] px-2 py-1 rounded-lg border border-[#8b6914]/35"
              title="Percepción Pasiva (10 + SAB + competencia si aplica)"
            >
              <i className="ph-bold ph-eye text-sm text-[#8b6914]"></i>
              <span className="text-[10px] text-[#6b4c2a]">PP</span>
              <span className="font-mono">{passivePerception}</span>
            </span>
          )}

          {/* Active conditions with optional round timer & Exhaustion level */}
          {(creature.conditions || []).filter(c => c !== 'Concentración').map(cond => {
            const dur = creature.conditionDurations?.[cond] || 0;
            const isExh = cond === 'Agotado';
            const exhLv = Math.max(1, Math.min(6, Number(creature.exhaustionLevel) || 1));
            return (
              <div
                key={cond}
                className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-lg bg-[#7a3c10]/12 text-[#7a3c10] border border-[#7a3c10]/35"
              >
                <span>{cond}</span>
                {isExh && (
                  <button
                    type="button"
                    onClick={() => onUpdate(creature.id, { exhaustionLevel: exhLv >= 6 ? 1 : exhLv + 1 })}
                    title={`Agotado Nivel ${exhLv} (−${exhLv * 2} a d20, −${exhLv * 5} ft) — clic para cambiar nivel`}
                    className="px-1 rounded bg-[#7a1c1c]/15 hover:bg-[#7a1c1c]/30 text-[#7a1c1c] font-mono text-[10px]"
                  >
                    Nv.{exhLv}
                  </button>
                )}
                {onSetConditionDuration && (
                  <button
                    type="button"
                    onClick={() => onSetConditionDuration(creature.id, cond, dur >= 10 ? 0 : dur + 1)}
                    onContextMenu={e => { e.preventDefault(); onSetConditionDuration(creature.id, cond, 0); }}
                    title={dur > 0 ? `Expira en ${dur} ${dur === 1 ? 'turno' : 'turnos'} (clic: +1 · clic der.: quitar)` : 'Fijar duración en turnos/rondas (clic para añadir 1 turno)'}
                    className={`px-1 rounded font-mono text-[10px] transition-colors ${
                      dur > 0
                        ? 'bg-[#3d2512] text-[#f2e0b6]'
                        : 'text-[#8b6914] hover:bg-[#8b6914]/20'
                    }`}
                  >
                    {dur > 0 ? `${dur}t` : <i className="ph-bold ph-timer text-[10px]"></i>}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    const nextDurations = { ...(creature.conditionDurations || {}) };
                    delete nextDurations[cond];
                    onUpdate(creature.id, {
                      conditions: (creature.conditions || []).filter(c => c !== cond),
                      conditionDurations: nextDurations,
                    });
                  }}
                  title={`Quitar ${cond}`}
                  className="opacity-65 hover:opacity-100 hover:text-[#7a1c1c]"
                >
                  <i className="ph-bold ph-x text-[10px]"></i>
                </button>
              </div>
            );
          })}

          {/* Active Concentration spell tag right in the character overview */}
          {(creature.conditions || []).includes('Concentración') && (
            <button
              type="button"
              onClick={() => onUpdate(creature.id, {
                conditions: (creature.conditions || []).filter(c => c !== 'Concentración'),
                concentrationSpell: '',
              })}
              title={creature.concentrationSpell
                ? `Concentrado en ${creature.concentrationSpell} — clic para terminar concentración`
                : 'Concentración activa — clic para quitar'}
              className="inline-flex items-center gap-1 text-xs font-bold px-2 py-1 rounded-lg bg-[#4a1c6b]/15 hover:bg-[#7a1c1c]/18 text-[#4a1c6b] hover:text-[#7a1c1c] border border-[#4a1c6b]/45 hover:border-[#7a1c1c]/45 transition-colors max-w-[220px]"
            >
              <i className="ph-bold ph-brain text-sm flex-shrink-0"></i>
              <span className="truncate">
                {creature.concentrationSpell ? `Conc.: ${creature.concentrationSpell}` : 'Concentración'}
              </span>
              <i className="ph-bold ph-x text-[10px] opacity-70 flex-shrink-0"></i>
            </button>
          )}
        </div>

        {/* Row 3: Inspector Detail Tabs */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1">
          {DETAIL_TABS.map(tab => {
            const isActive = activeTab === tab.id;
            const mechCount = tab.id === 'especial'
              ? (creature.customMechanics?.length || 0)
              : tab.id === 'diario'
                ? (creature.type === 'player'
                    ? (allCreatures || []).reduce((acc, c) => acc + (c.clues || []).filter(cl => cl?.revealed && (!cl.targetPlayerIds?.length || cl.targetPlayerIds.includes(creature.id))).length, 0)
                    : (creature.clues?.length || 0))
                : 0;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`flex items-center justify-center gap-1 text-[11px] font-bold py-1.5 px-1.5 rounded-lg border transition-all ${
                  isActive
                    ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512] shadow-sm'
                    : 'bg-[#faf4e8]/80 text-[#5c3317] border-[#8b6914]/35 hover:bg-[#e8d4a8] hover:text-[#2c1a0e]'
                }`}
              >
                {tab.id === 'clase' && classIconUrl ? (
                  <img
                    src={classIconUrl}
                    alt={creature.characterClass}
                    className={`w-3.5 h-3.5 flex-shrink-0 ${isActive ? '' : 'svg-ink'}`}
                    style={isActive ? {
                      filter: 'brightness(0) saturate(100%) invert(91%) sepia(24%) saturate(520%) hue-rotate(344deg) brightness(102%) contrast(93%)',
                    } : undefined}
                  />
                ) : (
                  <i className={`ph-bold ${tab.icon} text-xs flex-shrink-0`}></i>
                )}
                <span className="truncate">{tab.label}</span>
                {mechCount > 0 && (
                  <span
                    className={`text-[9px] font-mono px-1 rounded-full leading-4 flex-shrink-0 ${
                      isActive ? 'bg-[#f2e0b6]/20 text-[#f2e0b6]' : 'bg-[#8b6914]/20 text-[#5c3317]'
                    }`}
                  >
                    {mechCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Scrollable Inspector Body ── */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 custom-scrollbar pb-20">

        {/* ── Collapsible Stats + Saving Throws + Skills ── */}
        <div className="bg-[#faf4e8]/85 rounded-lg border border-[#8b6914]/30 overflow-hidden">
          <div className="flex items-center justify-between px-2.5 py-1.5 bg-[#e8d4a8]/45 border-b border-[#8b6914]/20">
            <button
              type="button"
              onClick={() => setStatsOpen(o => !o)}
              className="flex items-center gap-1.5 text-[11px] font-cinzel font-bold uppercase tracking-wider text-[#5c3317] hover:text-[#2c1a0e]"
            >
              <i className={`ph-bold ${statsOpen ? 'ph-caret-down' : 'ph-caret-right'} text-xs`}></i>
              Atributos y Salvaciones
            </button>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1">
                <span className="text-[10px] font-bold text-[#6b4c2a] uppercase">Comp.</span>
                <ProfBonusWidget creature={creature} pb={pb} onUpdate={onUpdate} />
              </div>
              {statsOpen && (
                <button
                  type="button"
                  onClick={() => setSkillsExpanded(v => !v)}
                  className={`flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded border transition-colors ${
                    skillsExpanded
                      ? 'bg-[#1a5c2a]/15 border-[#1a5c2a]/50 text-[#1a5c2a]'
                      : 'bg-[#faf4e8] border-[#8b6914]/35 text-[#6b4c2a] hover:bg-[#e8d4a8]'
                  }`}
                >
                  <i className="ph-bold ph-list-bullets text-xs"></i>
                  Habilidades
                </button>
              )}
            </div>
          </div>

          {statsOpen && (
            <>
              <div className="grid grid-cols-6 gap-1 px-2 py-2">
                {STAT_DEFS.map(stat => {
                  const raw = creature.stats?.[stat.key] ?? '';
                  const v = parseInt(raw, 10);
                  const mod = Number.isNaN(v) ? 0 : Math.floor((v - 10) / 2);
                  const modStr = Number.isNaN(v) ? '—' : (mod >= 0 ? `+${mod}` : `${mod}`);
                  const saveProf = creature.savingThrowProfs?.[stat.key] || false;
                  const saveVal = saveProf ? mod + pb : mod;
                  const saveStr = Number.isNaN(v) ? '—' : (saveVal >= 0 ? `+${saveVal}` : `${saveVal}`);
                  return (
                    <div key={stat.key} className="flex flex-col items-center gap-1 bg-[#f2e8d5]/60 rounded py-1.5 px-0.5 border border-[#8b6914]/15">
                      <span className="text-[10px] font-bold text-[#5c3317] uppercase">{stat.label}</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={2}
                        value={raw}
                        onChange={e => {
                          const clean = e.target.value.replace(/[^\d]/g, '').slice(0, 2);
                          onUpdateStat(creature.id, stat.key, clean);
                        }}
                        className="w-8 h-6 text-center font-bold bg-[#faf4e8] border border-[#8b6914]/35 rounded text-xs focus:border-[#1a3a6b] focus:outline-none focus:bg-white transition-colors text-[#2c1a0e]"
                      />
                      <div className="relative group/statval flex items-center gap-1 mt-0.5">
                        <button
                          type="button"
                          onClick={() => onToggleSavingThrowProf(creature.id, stat.key)}
                          title={saveProf ? 'Competente en salvación (clic para quitar)' : 'Sin competencia en salvación (clic para activar)'}
                          aria-label={`Competencia salvación ${stat.label}`}
                          className={`w-3 h-3 rounded-sm border transition-colors ${saveProf ? 'bg-[#1a3a6b] border-[#1a3a6b]' : 'bg-[#e8d4a8] border-[#8b6914]/50 hover:border-[#1a3a6b]'}`}
                        />
                        <button
                          type="button"
                          disabled={Number.isNaN(v)}
                          onClick={() => rollDice(
                            saveVal >= 0 ? `1d20+${saveVal}` : `1d20${saveVal}`,
                            `${creature.name} — ${saveProf ? 'Salvación' : 'Prueba / Salvación'} ${stat.label}`
                          )}
                          className={`text-xs font-mono font-bold leading-tight px-1 rounded hover:bg-[#1a3a6b]/15 transition-colors disabled:pointer-events-none ${saveProf ? 'text-[#1a3a6b]' : 'text-[#5c3317]'}`}
                        >
                          {saveStr}
                        </button>
                        {!Number.isNaN(v) && (
                          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-44 bg-[#2c1a0e] text-[#f2e0b6] text-[10px] rounded px-2.5 py-1.5 shadow-xl z-30 pointer-events-none invisible group-hover/statval:visible opacity-0 group-hover/statval:opacity-100 transition-opacity duration-150 text-left">
                            <div className="font-bold text-[#f2d08b]">
                              {stat.label} ({v}) · {saveStr}
                            </div>
                            <div className="leading-snug opacity-90 mt-0.5">
                              {saveProf
                                ? `Modificador (${modStr}) + Competencia (+${pb})`
                                : `Modificador de ${stat.label} (${modStr})`}
                            </div>
                            <div className="text-[9px] opacity-70 mt-0.5">
                              {saveProf
                                ? `Prueba sin comp.: ${modStr} · Clic para tirar`
                                : `Sin comp. en salvación · Clic para tirar`}
                            </div>
                            <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-[#2c1a0e]"></div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {skillsExpanded && (
                <div className="border-t border-[#8b6914]/20 px-2.5 py-2 space-y-1">
                  {STAT_DEFS.map(stat => {
                    const v = parseInt(creature.stats?.[stat.key], 10);
                    const mod = Number.isNaN(v) ? 0 : Math.floor((v - 10) / 2);
                    const statSkills = SKILLS.filter(s => s.ability === stat.key);
                    if (statSkills.length === 0) return null;
                    return (
                      <div key={stat.key} className="grid grid-cols-[2.5rem_1fr] gap-2 py-1 border-b last:border-b-0 border-[#8b6914]/15 items-start">
                        <span className="text-[10px] font-bold text-[#6b4c2a] uppercase pt-0.5">{stat.label}</span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1">
                          {statSkills.map(skill => {
                            const skillProf = creature.skillProfs?.[skill.key] || false;
                            const isClassSkill = classPool.includes(skill.key);
                            const skillMod = Number.isNaN(v)
                              ? '—'
                              : ((s) => (s >= 0 ? `+${s}` : `${s}`))(skillProf ? mod + pb : mod);
                            return (
                              <div key={skill.key} className="flex items-center gap-1.5 min-w-0">
                                <button
                                  type="button"
                                  onClick={() => onToggleSkillProf(creature.id, skill.key)}
                                  title={skillProf ? 'Competente' : isClassSkill ? 'Disponible para clase' : 'Sin competencia'}
                                  className={`flex-shrink-0 w-3 h-3 rounded-sm border transition-colors ${
                                    skillProf
                                      ? 'bg-[#1a5c2a] border-[#1a5c2a]'
                                      : isClassSkill
                                        ? 'bg-[#1a5c2a]/10 border-[#1a5c2a]/50 hover:border-[#1a5c2a]'
                                        : 'bg-[#e8d4a8] border-[#8b6914]/40 hover:border-[#8b6914]'
                                  }`}
                                />
                                <button
                                  type="button"
                                  disabled={Number.isNaN(v)}
                                  onClick={() => {
                                    const s = skillProf ? mod + pb : mod;
                                    rollDice(s >= 0 ? `1d20+${s}` : `1d20${s}`, `${creature.name} — ${skill.label}`);
                                  }}
                                  title={Number.isNaN(v) ? skill.label : `Tirar ${skill.label} (1d20${skillMod})`}
                                  className="flex-1 min-w-0 flex items-center gap-1 text-left rounded px-1 hover:bg-[#e8d4a8]/70 transition-colors disabled:pointer-events-none"
                                >
                                  <span className={`text-[11px] truncate ${skillProf ? 'font-bold text-[#1a5c2a]' : isClassSkill ? 'text-[#2c6b3a]' : 'text-[#5c3317]'}`}>
                                    {skill.label}
                                  </span>
                                  <span className={`text-[11px] font-mono font-bold ml-auto flex-shrink-0 ${skillProf ? 'text-[#1a5c2a]' : 'text-[#8b6914]'}`}>
                                    {skillMod}
                                  </span>
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {/* ── Compact Defenses (RES / INM / VULN) editor ── */}
        <div className="bg-[#faf4e8]/75 rounded-lg border border-[#8b6914]/25 px-2.5 py-2 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-cinzel font-bold uppercase tracking-wider text-[#5c3317] mr-1">
              Defensas
            </span>
            {[
              { key: 'resistances',     label: '+ RES',  toggle: onToggleResistance,    cls: 'text-[#1a3a6b] border-[#1a3a6b]/35' },
              { key: 'immunities',      label: '+ INM',  toggle: onToggleImmunity,      cls: 'text-[#8b6914] border-[#8b6914]/40' },
              { key: 'vulnerabilities', label: '+ VULN', toggle: onToggleVulnerability, cls: 'text-[#7a3c10] border-[#7a3c10]/35' },
            ].map(({ key, label, toggle, cls }) => {
              const vals = creature[key] || [];
              return (
                <select
                  key={key}
                  className={`bg-[#faf4e8] text-[10px] font-bold rounded border px-1.5 py-0.5 cursor-pointer hover:bg-[#e8d4a8] focus:outline-none ${cls}`}
                  onChange={e => { if (e.target.value) toggle(creature.id, e.target.value); e.target.value = ''; }}
                  value=""
                >
                  <option value="">{label}</option>
                  {DAMAGE_TYPES.filter(d => !vals.includes(d)).map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              );
            })}
          </div>

          {hasAnyRiv && (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {[
                { key: 'resistances',     prefix: 'RES',  toggle: onToggleResistance    },
                { key: 'immunities',      prefix: 'INM',  toggle: onToggleImmunity      },
                { key: 'vulnerabilities', prefix: 'VULN', toggle: onToggleVulnerability },
              ].map(({ key, prefix, toggle }) =>
                (creature[key] || []).map(val => {
                  const dmg = DAMAGE_TYPE_STYLES[val] || { color: '#6b4c2a', icon: 'ph-circle' };
                  return (
                    <button
                      key={`${key}-${val}`}
                      type="button"
                      onClick={() => toggle(creature.id, val)}
                      style={{ color: dmg.color, borderColor: `${dmg.color}50`, backgroundColor: `${dmg.color}18` }}
                      className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded border hover:opacity-70 transition-opacity"
                      title={`${prefix}: ${val} (clic para quitar)`}
                    >
                      <span className="opacity-75 text-[9px]">{prefix}</span>
                      <DamageTypeIcon type={val} size={11} />
                      {val}
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* ── Active Tab Details (Combate / Magia / Clase / Perfil / Especial) ── */}
        <ExpandableDetails
          key={creature.id}
          inInspector
          creature={creature}
          activeTab={activeTab}
          onUpdate={onUpdate}
          onUpdateWeapon={onUpdateWeapon}
          onAddWeapon={onAddWeapon}
          onRemoveWeapon={onRemoveWeapon}
          onToggleResistance={onToggleResistance}
          onToggleImmunity={onToggleImmunity}
          onToggleVulnerability={onToggleVulnerability}
          onToggleArmorProf={onToggleArmorProf}
          onToggleWeaponProf={onToggleWeaponProf}
          onAddSpell={onAddSpell}
          onAddSpells={onAddSpells}
          onRemoveSpell={onRemoveSpell}
          onSetCharacterClass={onSetCharacterClass}
          onSetCreatureLevel={onSetCreatureLevel}
          onUpdateClassResource={onUpdateClassResource}
          onUpdateClassResourceMax={onUpdateClassResourceMax}
          onSyncClassResources={onSyncClassResources}
          onCleanEmptyWeapons={onCleanEmptyWeapons}
          allCreatures={allCreatures}
          defaultSessionLabel={defaultSessionLabel}
          onSummonCompanion={onSummonCompanion}
          onDismissCompanion={onDismissCompanion}
          onApplyRest={onApplyRest}
          onAddItem={onAddItem}
          onRemoveItem={onRemoveItem}
          onUpdateItem={onUpdateItem}
          onAddNote={onAddNote}
          onRemoveNote={onRemoveNote}
          onUpdateNote={onUpdateNote}
        />
      </div>

      {tokenEditorOpen && (
        <Suspense fallback={null}>
          <TokenEditorModal
            creatureName={creature.name}
            creatureType={creature.type}
            initialToken={creature.token || ''}
            initialFrame={creature.tokenFrame || 'auto'}
            initialMode={creature.tokenMode || 'circle'}
            onSave={({ token, tokenFrame, tokenMode }) =>
              onUpdate(creature.id, { token, tokenFrame, tokenMode })
            }
            onRemove={() =>
              onUpdate(creature.id, { token: '', tokenFrame: 'auto', tokenMode: 'circle' })
            }
            onClose={() => setTokenEditorOpen(false)}
          />
        </Suspense>
      )}
      {exportSheetOpen && (
        <Suspense fallback={null}>
          <CharacterSheetExportModal
            creature={creature}
            onClose={() => setExportSheetOpen(false)}
          />
        </Suspense>
      )}
    </aside>
  );
}

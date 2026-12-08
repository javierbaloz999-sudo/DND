import { useState, useMemo, useEffect, useRef, lazy, Suspense } from 'react';
import weaponsData from '../data/weapons.json';
import WeaponIcon, { WeaponsHeaderIcon } from './WeaponIcon.jsx';
import { RARITY_BADGE_CLS } from '../utils/customCards.js';
import { printCardsSheet } from '../utils/itemCardExport.js';

const ItemCardForgeModal = lazy(() => import('./ItemCardForgeModal.jsx'));
import {
  loadCustomWeapons,
  saveWeaponToCompendium,
  deleteCustomWeapon,
  loadWeaponModules,
  createWeaponModule,
  saveWeaponToModule,
  deleteWeaponFromModule,
  deleteWeaponModule,
  exportWeaponModule,
  importWeaponModuleFromJson,
  getLastWeaponCompendiumDest,
} from '../utils/customWeapons.js';

const MASTERIES = ['Partir', 'Rozar', 'Mellar', 'Empujar', 'Debilitar', 'Ralentizar', 'Derribar', 'Hostigar'];

const MASTERY_DESCRIPTIONS = {
  'Partir':     'Al impactar, atacas a otra criatura adyacente con la misma tirada de daño.',
  'Rozar':      'Al fallar, causas daño igual a tu modificador de característica.',
  'Mellar':     'Como parte de la acción de Ataque, realizas un ataque adicional sin bonificador.',
  'Empujar':    'Al impactar, puedes empujar al objetivo 10 pies.',
  'Debilitar':  'Al impactar, el objetivo tiene desventaja en su siguiente tirada de ataque.',
  'Ralentizar': 'Al impactar, la velocidad del objetivo se reduce 10 pies hasta tu próximo turno.',
  'Derribar':   'Al impactar, el objetivo debe superar una salvación de CON o quedar tumbado.',
  'Hostigar':   'Al impactar, tienes ventaja en tu próximo ataque contra ese objetivo.',
};

const MASTERY_COLORS = {
  'Partir':     'bg-[#7a1c1c]/15 text-[#7a1c1c] border-[#7a1c1c]/35',
  'Rozar':      'bg-[#7a3c10]/15 text-[#7a3c10] border-[#7a3c10]/35',
  'Mellar':     'bg-[#8b6914]/15 text-[#8b6914] border-[#8b6914]/35',
  'Empujar':    'bg-[#1a3a6b]/15 text-[#1a3a6b] border-[#1a3a6b]/35',
  'Debilitar':  'bg-[#4a1c6b]/15 text-[#4a1c6b] border-[#4a1c6b]/35',
  'Ralentizar': 'bg-[#1a5c6b]/15 text-[#1a5c6b] border-[#1a5c6b]/35',
  'Derribar':   'bg-[#1a5c2a]/15 text-[#1a5c2a] border-[#1a5c2a]/35',
  'Hostigar':   'bg-[#5c4a10]/15 text-[#5c4a10] border-[#5c4a10]/35',
};

const CATEGORY_LABELS = { '': 'Todos', melee: 'Cuerpo a cuerpo', ranged: 'A distancia' };
const PROF_LABELS     = { '': 'Todas', simple: 'Simple', martial: 'Marcial' };

const normalizeText = (s) =>
  String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const EMPTY_FORM = {
  name: '',
  dmg: '',
  magicBonus: 0,
  hitStat: '',
  range: '',
  category: 'melee',
  proficiency: 'martial',
  mastery: '',
  description: '',
};

export default function WeaponPickerModal({ onSelect, onClose }) {
  const [activeTab, setActiveTab] = useState('general'); // 'general' | 'custom' | 'modules'
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [profFilter, setProfFilter] = useState('');
  const [masteryFilter, setMasteryFilter] = useState('');
  const [tooltip, setTooltip] = useState(null);

  const [customWeapons, setCustomWeapons] = useState(() => loadCustomWeapons());
  const [modules, setModules] = useState(() => loadWeaponModules());
  const [activeModuleId, setActiveModuleId] = useState(() => {
    const last = getLastWeaponCompendiumDest();
    const mods = loadWeaponModules();
    if (last?.scope === 'module' && mods.some(m => m.id === last.moduleId)) return last.moduleId;
    return mods[0]?.id || null;
  });

  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [confirmDeleteModId, setConfirmDeleteModId] = useState(null);
  const [statusMsg, setStatusMsg] = useState(null);
  const fileInputRef = useRef(null);

  // Full Weapon & Card Forge editor state (for creating new or editing saved custom/module weapons)
  const [forgeTarget, setForgeTarget] = useState(null); // { initialCard, scope: 'new' | 'custom' | 'module', moduleId?: string }

  // Inline "Crear arma" quick form state (kept optional if needed)
  const [creatingWeapon, setCreatingWeapon] = useState(false);
  const [weaponForm, setWeaponForm] = useState(EMPTY_FORM);
  const [formDestScope, setFormDestScope] = useState('general'); // 'general' | 'module'
  const [formDestModId, setFormDestModId] = useState('');
  const [formNewModName, setFormNewModName] = useState('');

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const showToast = (ok, text) => {
    setStatusMsg({ ok, text });
    setTimeout(() => setStatusMsg(null), 3500);
  };

  const activeModule = useMemo(
    () => modules.find(m => m.id === activeModuleId) || modules[0] || null,
    [modules, activeModuleId]
  );

  const sourceList = useMemo(() => {
    if (activeTab === 'custom') return customWeapons;
    if (activeTab === 'modules') return activeModule ? activeModule.weapons : [];
    return [...customWeapons, ...weaponsData];
  }, [activeTab, customWeapons, activeModule]);

  const filtered = useMemo(() => {
    const q = normalizeText(search.trim());
    return sourceList.filter(w => {
      if (categoryFilter && w.category !== categoryFilter) return false;
      if (profFilter && w.proficiency !== profFilter) return false;
      if (masteryFilter && w.mastery !== masteryFilter) return false;
      if (q && !normalizeText(w.name).includes(q) && !normalizeText(w.description).includes(q)) return false;
      return true;
    });
  }, [sourceList, search, categoryFilter, profFilter, masteryFilter]);

  const totalModuleWeapons = modules.reduce((acc, m) => acc + (m.weapons?.length || 0), 0);

  const openCreateWeaponForm = () => {
    setForgeTarget({
      initialCard: search.trim() ? { name: search.trim(), itemKind: 'weapon' } : null,
      scope: 'new',
      moduleId: activeTab === 'modules' ? activeModule?.id : null,
    });
  };

  const handleSaveNewWeapon = (equipImmediately = false) => {
    if (!weaponForm.name.trim()) return;
    const payload = {
      name: weaponForm.name.trim(),
      dmg: weaponForm.dmg.trim(),
      hit: '',
      magicBonus: parseInt(weaponForm.magicBonus, 10) || 0,
      hitStat: weaponForm.hitStat || '',
      addModToDmg: true,
      range: weaponForm.range.trim(),
      description: weaponForm.description.trim(),
      category: weaponForm.category,
      proficiency: weaponForm.proficiency,
      mastery: weaponForm.mastery || null,
    };

    let savedEntry = payload;
    if (formDestScope === 'module') {
      const targetId = formDestModId === '__new__' ? '' : formDestModId;
      const res = saveWeaponToModule(payload, targetId, formNewModName);
      if (!res) {
        showToast(false, 'Selecciona o escribe el nombre de una carpeta de módulo.');
        return;
      }
      savedEntry = res.entry;
      const nextMods = loadWeaponModules();
      setModules(nextMods);
      setActiveModuleId(res.moduleId);
      setActiveTab('modules');
      showToast(true, `${res.updated ? 'Actualizada' : 'Guardada'} en "${res.moduleName}"`);
    } else {
      const res = saveWeaponToCompendium(payload);
      savedEntry = res.entry;
      setCustomWeapons(loadCustomWeapons());
      if (activeTab === 'modules') setActiveTab('custom');
      showToast(true, `${res.updated ? 'Actualizada' : 'Guardada'} en Mis Propios`);
    }

    setCreatingWeapon(false);
    setWeaponForm(EMPTY_FORM);

    if (equipImmediately) {
      onSelect(savedEntry);
      onClose();
    }
  };

  const handleDeleteCustom = (e, weapon) => {
    e.stopPropagation();
    setCustomWeapons(deleteCustomWeapon(weapon.id || weapon.name));
  };

  const handleDeleteFromModule = (e, weapon) => {
    e.stopPropagation();
    if (!activeModule) return;
    setModules(deleteWeaponFromModule(activeModule.id, weapon.id || weapon.name));
  };

  const handleCreateFolder = (e) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    const created = createWeaponModule(newFolderName);
    if (created) {
      const updated = loadWeaponModules();
      setModules(updated);
      setActiveModuleId(created.id);
    }
    setNewFolderName('');
    setCreatingFolder(false);
  };

  const handleDeleteFolder = (modId) => {
    const next = deleteWeaponModule(modId);
    setModules(next);
    if (activeModuleId === modId) {
      setActiveModuleId(next[0]?.id || null);
    }
    setConfirmDeleteModId(null);
  };

  const handleImportModuleFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const baseName = file.name
          .replace(/\.json$/i, '')
          .replace(/^(armas|compendio)_/i, '')
          .replace(/_/g, ' ');
        const { modules: nextMods, importedModule, count } = importWeaponModuleFromJson(ev.target.result, baseName);
        setModules(nextMods);
        setActiveModuleId(importedModule.id);
        setActiveTab('modules');
        showToast(true, `Importado "${importedModule.name}" (${count} arma${count !== 1 ? 's' : ''})`);
      } catch (err) {
        showToast(false, err.message);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Catálogo y Compendio de Armas"
      onClick={onClose}
    >
      <div className="absolute inset-0 bg-[#2c1a0e]/50 backdrop-blur-sm" />
      <div
        className="relative z-10 bg-[#f0e6cc] border border-[#8b6914] rounded-xl shadow-2xl w-full max-w-lg flex flex-col overflow-hidden"
        style={{ maxHeight: '88vh' }}
        onClick={e => e.stopPropagation()}
      >
        <input
          type="file"
          accept=".json"
          ref={fileInputRef}
          onChange={handleImportModuleFile}
          style={{ display: 'none' }}
        />

        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-[#8b6914]/40 bg-[#e8d4a8]/65">
          <div className="flex items-center gap-2">
            <WeaponsHeaderIcon className="w-4 h-4 text-[#7a3c10]" />
            <span className="text-sm font-bold text-[#2c1a0e] font-cinzel">Armas y Compendios</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openCreateWeaponForm}
              className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-lg border bg-[#1a5c2a]/12 hover:bg-[#1a5c2a]/20 text-[#1a5c2a] border-[#1a5c2a]/35 transition-colors"
              title="Crear arma nueva (datos básicos + rareza, propiedades, niveles o carta imprimible)"
            >
              <i className="ph-bold ph-plus text-xs"></i>
              <span>Crear arma</span>
            </button>
            <button type="button" onClick={onClose} className="text-[#6b4c2a] hover:text-[#2c1a0e] transition-colors">
              <i className="ph-bold ph-x"></i>
            </button>
          </div>
        </div>

        {/* Top Scope Tabs (matching MonsterPickerModal) */}
        <div className="px-4 pt-2.5 pb-2 bg-[#e8d4a8]/35 border-b border-[#8b6914]/30 grid grid-cols-3 gap-1.5">
          {[
            { id: 'general', label: 'Catálogo',    icon: 'ph-book-open', count: null },
            { id: 'custom',  label: 'Mis Propios', icon: 'ph-star',      count: customWeapons.length },
            { id: 'modules', label: 'Módulos',     icon: 'ph-folders',   count: totalModuleWeapons },
          ].map(tab => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center justify-center gap-1.5 text-xs font-bold py-1.5 px-2 rounded-lg border transition-colors ${
                  active
                    ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512] shadow-sm'
                    : 'bg-[#faf4e8]/80 text-[#5c3317] border-[#8b6914]/35 hover:bg-[#e8d4a8]'
                }`}
              >
                <i className={`ph-bold ${tab.icon} text-xs`}></i>
                <span>{tab.label}</span>
                {tab.count !== null && (
                  <span className={`text-[10px] px-1.5 py-0 rounded-full ${active ? 'bg-[#f2e0b6]/20 text-[#f2e0b6]' : 'bg-[#8b6914]/15 text-[#5c3317]'}`}>
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Status Toast inside modal */}
        {statusMsg && (
          <div className={`mx-4 mt-2 text-[11px] font-bold px-2.5 py-1.5 rounded-lg border flex items-center gap-1.5 ${
            statusMsg.ok
              ? 'bg-[#1a5c2a]/12 text-[#1a5c2a] border-[#1a5c2a]/35'
              : 'bg-[#7a1c1c]/12 text-[#7a1c1c] border-[#7a1c1c]/35'
          }`}>
            <i className={`ph-bold ${statusMsg.ok ? 'ph-check-circle' : 'ph-warning-circle'} text-xs`}></i>
            <span>{statusMsg.text}</span>
          </div>
        )}

        {/* Inline Create Custom Weapon Form */}
        {creatingWeapon && (
          <div className="px-4 py-3 bg-[#faf4e8]/90 border-b border-[#8b6914]/35 space-y-2.5">
            <div className="flex items-center gap-2">
              <span className={`w-7 h-7 rounded-lg flex items-center justify-center border border-[#8b6914]/30 bg-[#e8d4a8]/60 flex-shrink-0 ${weaponForm.category === 'ranged' ? 'text-[#1a5c8b]' : 'text-[#7a3c10]'}`}>
                <WeaponIcon name={weaponForm.name} category={weaponForm.category} className="w-4 h-4" />
              </span>
              <input
                type="text"
                value={weaponForm.name}
                onChange={e => setWeaponForm(f => ({ ...f, name: e.target.value }))}
                placeholder="Nombre del arma (ej. Hacha llameante +1)"
                autoFocus
                className="flex-1 bg-white border border-[#8b6914]/45 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#2c1a0e] placeholder-[#a08060] focus:outline-none focus:border-[#7a3c10]"
              />
            </div>

            <div className="grid grid-cols-12 gap-1.5">
              <input
                type="text"
                value={weaponForm.dmg}
                onChange={e => setWeaponForm(f => ({ ...f, dmg: e.target.value }))}
                placeholder="Daño base (ej. 1d8 cortante)"
                className="col-span-6 bg-white border border-[#8b6914]/40 rounded-lg px-2.5 py-1 text-xs text-[#2c1a0e] placeholder-[#a08060] focus:outline-none focus:border-[#7a3c10]"
              />
              <div
                className="col-span-3 flex items-center bg-white border border-[#8b6914]/40 rounded-lg overflow-hidden"
                title="Bonificador mágico del arma (se suma automáticamente al ataque y al daño)"
              >
                <span className="text-[10px] font-bold text-[#8b6914] pl-2 pr-1 select-none whitespace-nowrap">Bono</span>
                <input
                  type="number"
                  min="-5"
                  max="10"
                  value={weaponForm.magicBonus}
                  onChange={e => setWeaponForm(f => ({ ...f, magicBonus: parseInt(e.target.value, 10) || 0 }))}
                  className="w-full py-1 pr-1.5 text-xs font-mono font-bold text-center text-[#1a3a6b] bg-transparent focus:outline-none"
                />
              </div>
              <select
                value={weaponForm.hitStat}
                onChange={e => setWeaponForm(f => ({ ...f, hitStat: e.target.value }))}
                title="Característica para ataque y daño (Auto detecta FUE/DES/Sutil)"
                className="col-span-3 bg-white border border-[#8b6914]/40 rounded-lg px-1.5 py-1 text-[11px] font-semibold text-[#2c1a0e] focus:outline-none"
              >
                <option value="">Atrib: Auto</option>
                <option value="str">FUE</option>
                <option value="dex">DES</option>
                <option value="con">CON</option>
                <option value="int">INT</option>
                <option value="wis">SAB</option>
                <option value="cha">CAR</option>
              </select>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <select
                value={weaponForm.category}
                onChange={e => setWeaponForm(f => ({ ...f, category: e.target.value }))}
                className="bg-white border border-[#8b6914]/40 rounded-lg px-2 py-1 text-[11px] text-[#2c1a0e] focus:outline-none"
              >
                <option value="melee">Cuerpo a cuerpo</option>
                <option value="ranged">A distancia</option>
              </select>
              <select
                value={weaponForm.proficiency}
                onChange={e => setWeaponForm(f => ({ ...f, proficiency: e.target.value }))}
                className="bg-white border border-[#8b6914]/40 rounded-lg px-2 py-1 text-[11px] text-[#2c1a0e] focus:outline-none"
              >
                <option value="simple">Simple</option>
                <option value="martial">Marcial</option>
              </select>
              <select
                value={weaponForm.mastery}
                onChange={e => setWeaponForm(f => ({ ...f, mastery: e.target.value }))}
                className="bg-white border border-[#8b6914]/40 rounded-lg px-2 py-1 text-[11px] text-[#2c1a0e] focus:outline-none"
              >
                <option value="">Sin maestría</option>
                {MASTERIES.map(m => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <input
                type="text"
                value={weaponForm.range}
                onChange={e => setWeaponForm(f => ({ ...f, range: e.target.value }))}
                placeholder="Alcance (ej. 20/60)"
                className="bg-white border border-[#8b6914]/40 rounded-lg px-2 py-1 text-[11px] text-[#2c1a0e] placeholder-[#a08060] focus:outline-none"
              />
              <input
                type="text"
                value={weaponForm.description}
                onChange={e => setWeaponForm(f => ({ ...f, description: e.target.value }))}
                placeholder="Propiedad / nota especial (opcional)"
                className="col-span-2 bg-white border border-[#8b6914]/40 rounded-lg px-2 py-1 text-[11px] text-[#2c1a0e] placeholder-[#a08060] focus:outline-none"
              />
            </div>

            {/* Destination folder selector */}
            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#8b6914]/20">
              <span className="text-[10px] font-bold uppercase text-[#6b4c2a]">Guardar en:</span>
              <button
                type="button"
                onClick={() => setFormDestScope('general')}
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border transition-colors ${
                  formDestScope === 'general'
                    ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                    : 'bg-[#e8d4a8]/70 text-[#5c3317] border-[#8b6914]/35'
                }`}
              >
                Mis Propios
              </button>
              <button
                type="button"
                onClick={() => {
                  setFormDestScope('module');
                  if (!formDestModId) setFormDestModId(modules[0]?.id || '__new__');
                }}
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border transition-colors ${
                  formDestScope === 'module'
                    ? 'bg-[#7a1c1c] text-[#f2e0b6] border-[#7a1c1c]'
                    : 'bg-[#e8d4a8]/70 text-[#5c3317] border-[#8b6914]/35'
                }`}
              >
                Carpeta de Módulo
              </button>

              {formDestScope === 'module' && (
                <select
                  value={formDestModId}
                  onChange={e => setFormDestModId(e.target.value)}
                  className="bg-white border border-[#8b6914]/40 rounded-lg px-2 py-0.5 text-[11px] text-[#2c1a0e] focus:outline-none flex-1 min-w-[130px]"
                >
                  {modules.map(m => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
                  <option value="__new__">+ Nueva carpeta…</option>
                </select>
              )}
            </div>

            {formDestScope === 'module' && (formDestModId === '__new__' || modules.length === 0) && (
              <input
                type="text"
                value={formNewModName}
                onChange={e => setFormNewModName(e.target.value)}
                placeholder="Nombre de la nueva carpeta de módulo..."
                className="w-full bg-white border border-[#8b6914]/45 rounded-lg px-2.5 py-1 text-xs text-[#2c1a0e] focus:outline-none"
              />
            )}

            <div className="flex justify-end gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => setCreatingWeapon(false)}
                className="px-2.5 py-1 text-[11px] font-bold text-[#6b4c2a] hover:text-[#2c1a0e]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!weaponForm.name.trim()}
                onClick={() => handleSaveNewWeapon(false)}
                className="px-2.5 py-1 text-[11px] font-bold bg-[#3d2512] hover:bg-[#5c3317] disabled:opacity-40 text-[#f2e0b6] rounded-lg transition-colors"
              >
                Guardar
              </button>
              <button
                type="button"
                disabled={!weaponForm.name.trim()}
                onClick={() => handleSaveNewWeapon(true)}
                className="px-3 py-1 text-[11px] font-bold bg-[#1a5c2a] hover:bg-[#144720] disabled:opacity-40 text-[#f2e0b6] rounded-lg transition-colors"
              >
                Guardar y equipar
              </button>
            </div>
          </div>
        )}

        {/* Module Folders Strip (only on Módulos tab — mirrors MonsterPickerModal) */}
        {activeTab === 'modules' && (
          <div className="px-4 py-2.5 bg-[#faf4e8]/75 border-b border-[#8b6914]/30 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {modules.map(mod => {
                const selected = activeModule?.id === mod.id;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => { setActiveModuleId(mod.id); setConfirmDeleteModId(null); }}
                    className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full border transition-colors ${
                      selected
                        ? 'bg-[#7a1c1c] text-[#f2e0b6] border-[#7a1c1c]'
                        : 'bg-[#e8d4a8]/80 text-[#5c3317] border-[#8b6914]/35 hover:bg-[#d8c290]'
                    }`}
                  >
                    <i className="ph-bold ph-folder text-xs"></i>
                    <span>{mod.name}</span>
                    <span className="opacity-80 text-[10px]">({mod.weapons.length})</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setCreatingFolder(v => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-full border border-dashed border-[#1a5c2a]/50 text-[#1a5c2a] bg-[#1a5c2a]/8 hover:bg-[#1a5c2a]/15 transition-colors"
              >
                <i className="ph-bold ph-folder-plus text-xs"></i>
                Nueva carpeta
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-1 rounded-full border border-[#1a3a6b]/40 text-[#1a3a6b] bg-[#1a3a6b]/8 hover:bg-[#1a3a6b]/15 transition-colors ml-auto"
                title="Importar una carpeta de armas desde archivo .json"
              >
                <i className="ph-bold ph-upload-simple text-xs"></i>
                Importar .json
              </button>
            </div>

            {creatingFolder && (
              <form onSubmit={handleCreateFolder} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newFolderName}
                  onChange={e => setNewFolderName(e.target.value)}
                  placeholder="Nombre del módulo (ej. Reliquias de Barovia)"
                  autoFocus
                  className="flex-1 bg-white border border-[#8b6914]/50 rounded-lg px-2.5 py-1 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 text-xs font-bold bg-[#1a5c2a] text-[#f2e0b6] rounded-lg"
                >
                  Crear
                </button>
                <button
                  type="button"
                  onClick={() => { setCreatingFolder(false); setNewFolderName(''); }}
                  className="px-2 py-1 text-xs font-bold text-[#6b4c2a]"
                >
                  Cancelar
                </button>
              </form>
            )}

            {activeModule && (
              <div className="flex items-center justify-between pt-1 border-t border-[#8b6914]/20 text-[11px]">
                <span className="font-bold text-[#5c3317] truncate">
                  Carpeta: <span className="text-[#2c1a0e]">{activeModule.name}</span>
                  {activeModule.monsters.length > 0 && (
                    <span className="font-normal text-[#8a6d50] ml-1.5">
                      ({activeModule.monsters.length} criatura{activeModule.monsters.length !== 1 ? 's' : ''})
                    </span>
                  )}
                </span>
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => printCardsSheet(activeModule.weapons, { columns: 2, showCutMarks: true, sheetTitle: `Armas — ${activeModule.name}` })}
                    disabled={activeModule.weapons.length === 0}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#4a1c6b]/12 hover:bg-[#4a1c6b]/20 disabled:opacity-40 text-[#4a1c6b] border border-[#4a1c6b]/30 font-bold transition-colors"
                    title="Imprimir todas las armas de esta carpeta en una hoja PDF"
                  >
                    <i className="ph-bold ph-printer text-xs"></i>
                    Imprimir
                  </button>
                  <button
                    type="button"
                    onClick={() => exportWeaponModule(activeModule)}
                    disabled={activeModule.weapons.length === 0}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#1a3a6b]/10 hover:bg-[#1a3a6b]/20 disabled:opacity-40 text-[#1a3a6b] border border-[#1a3a6b]/30 font-bold transition-colors"
                    title="Exportar las armas de esta carpeta a un archivo .json"
                  >
                    <i className="ph-bold ph-download-simple text-xs"></i>
                    Exportar .json
                  </button>
                  {confirmDeleteModId === activeModule.id ? (
                    <div className="inline-flex items-center gap-1 bg-[#7a1c1c]/12 px-2 py-0.5 rounded border border-[#7a1c1c]/40">
                      <span className="text-[10px] font-bold text-[#7a1c1c]">
                        {activeModule.monsters.length > 0 ? '¿Borrar módulo entero?' : '¿Borrar?'}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteFolder(activeModule.id)}
                        className="text-[10px] font-bold text-[#7a1c1c] hover:underline"
                      >
                        Sí
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteModId(null)}
                        className="text-[10px] font-bold text-[#6b4c2a]"
                      >
                        No
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteModId(activeModule.id)}
                      className="p-1 text-[#6b4c2a] hover:text-[#7a1c1c] rounded transition-colors"
                      title="Eliminar carpeta de módulo"
                    >
                      <i className="ph-bold ph-trash text-xs"></i>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Filters */}
        <div className="px-4 pt-2.5 pb-2 flex flex-col gap-2 border-b border-[#8b6914]/30 bg-[#faf4e8]/40">
          <input
            type="text"
            placeholder="Buscar arma..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            autoFocus={!creatingWeapon}
            className="w-full bg-[#faf4e8] border border-[#8b6914]/40 rounded-lg text-xs px-3 py-1.5 text-[#2c1a0e] placeholder-[#a08060] focus:border-[#7a3c10] focus:outline-none transition-colors"
          />
          <div className="flex flex-wrap gap-x-3 gap-y-1.5 items-center">
            {/* Category pills */}
            <div className="flex flex-wrap gap-1 items-center">
              <span className="text-[9px] uppercase text-[#8b6914] font-bold mr-0.5">Tipo</span>
              {Object.entries(CATEGORY_LABELS).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setCategoryFilter(val)}
                  className={`text-[10px] px-2 py-0.5 rounded-full font-bold transition-colors ${categoryFilter === val ? 'bg-[#7a3c10] text-[#f2e0b6]' : 'bg-[#e8d4a8] text-[#6b4c2a] hover:text-[#2c1a0e]'}`}
                >
                  {label}
                </button>
              ))}
            </div>
            {/* Proficiency pills */}
            <div className="flex flex-wrap gap-1 items-center">
              <span className="text-[9px] uppercase text-[#8b6914] font-bold mr-0.5">Prof.</span>
              {Object.entries(PROF_LABELS).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setProfFilter(val)}
                  className={`text-[10px] px-2 py-0.5 rounded-full font-bold transition-colors ${profFilter === val ? 'bg-[#1a3a6b] text-[#f2e0b6]' : 'bg-[#e8d4a8] text-[#6b4c2a] hover:text-[#2c1a0e]'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          {/* Mastery pills */}
          <div className="flex flex-wrap gap-1 items-center">
            <span className="text-[9px] uppercase text-[#8b6914] font-bold mr-0.5">Maestría</span>
            <button
              type="button"
              onClick={() => setMasteryFilter('')}
              className={`text-[10px] px-2 py-0.5 rounded-full font-bold transition-colors ${masteryFilter === '' ? 'bg-[#3d2512] text-[#f2e0b6]' : 'bg-[#e8d4a8] text-[#6b4c2a] hover:text-[#2c1a0e]'}`}
            >
              Todas
            </button>
            {MASTERIES.map(m => (
              <button
                key={m}
                type="button"
                onClick={() => setMasteryFilter(masteryFilter === m ? '' : m)}
                onMouseEnter={() => setTooltip(m)}
                onMouseLeave={() => setTooltip(null)}
                className={`text-[10px] px-2 py-0.5 rounded-full font-bold border transition-colors relative ${masteryFilter === m ? MASTERY_COLORS[m] + ' ring-1 ring-current' : 'bg-[#e8d4a8] text-[#6b4c2a] border-[#8b6914]/30 hover:text-[#2c1a0e]'}`}
              >
                {m}
              </button>
            ))}
          </div>
          {tooltip && MASTERY_DESCRIPTIONS[tooltip] && (
            <div className="text-[10px] text-[#2c1a0e] bg-[#faf4e8] border border-[#8b6914]/40 rounded px-2 py-1.5 italic">
              <span className="font-bold not-italic">{tooltip}:</span> {MASTERY_DESCRIPTIONS[tooltip]}
            </div>
          )}
        </div>

        {/* Weapon list */}
        <div className="overflow-y-auto custom-scrollbar flex-1 bg-[#faf4e8]/80">
          {filtered.length === 0 ? (
            <div className="text-center text-[#6b4c2a] text-xs py-8 px-4 space-y-2">
              <p>
                {activeTab === 'modules' && modules.length === 0
                  ? 'Aún no tienes carpetas de módulo. Crea una arriba o guarda un arma desde la ficha.'
                  : activeTab === 'modules' && activeModule && activeModule.weapons.length === 0
                    ? `La carpeta "${activeModule.name}" todavía no tiene armas. Pulsa "+ Crear arma" o guarda una desde la ficha.`
                    : activeTab === 'custom' && customWeapons.length === 0
                      ? 'Aún no has guardado armas en Mis Propios.'
                      : 'Sin resultados para estos filtros.'}
              </p>
              {!creatingWeapon && (
                <button
                  type="button"
                  onClick={openCreateWeaponForm}
                  className="inline-flex items-center gap-1 text-[11px] font-bold px-3 py-1 rounded-lg bg-[#1a5c2a]/12 hover:bg-[#1a5c2a]/20 text-[#1a5c2a] border border-[#1a5c2a]/35 transition-colors"
                >
                  <i className="ph-bold ph-plus text-xs"></i>
                  Crear arma aquí
                </button>
              )}
            </div>
          ) : (
            filtered.map((w, i) => (
              <div
                key={w.id || `${w.name}-${i}`}
                role="button"
                tabIndex={0}
                onClick={() => {
                  onSelect({
                    name: w.name,
                    dmg: w.dmg || '',
                    hit: w.hit || '',
                    magicBonus: parseInt(w.magicBonus, 10) || 0,
                    hitStat: w.hitStat || '',
                    addModToDmg: w.addModToDmg !== false,
                    range: w.range || '',
                    description: w.description || '',
                    category: w.category || 'melee',
                    proficiency: w.proficiency || 'martial',
                    mastery: w.mastery || null,
                    itemKind: w.itemKind || 'weapon',
                    subtitle: w.subtitle || '',
                    rarity: w.rarity || '',
                    requiresAttunement: Boolean(w.requiresAttunement),
                    attunementNote: w.attunementNote || '',
                    cardImage: w.cardImage || '',
                    imagePosY: typeof w.imagePosY === 'number' ? w.imagePosY : 50,
                    lore: w.lore || '',
                    quote: w.quote || '',
                    showCombatStats: w.showCombatStats !== false,
                    currentLevel: Number(w.currentLevel) || 0,
                    printUnlockedOnly: Boolean(w.printUnlockedOnly),
                    levels: Array.isArray(w.levels) ? w.levels : [],
                    charges: w.charges || null,
                    traits: Array.isArray(w.traits) ? w.traits : [],
                  });
                  onClose();
                }}
                onKeyDown={e => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect({
                      name: w.name,
                      dmg: w.dmg || '',
                      hit: w.hit || '',
                      magicBonus: parseInt(w.magicBonus, 10) || 0,
                      hitStat: w.hitStat || '',
                      addModToDmg: w.addModToDmg !== false,
                      range: w.range || '',
                      description: w.description || '',
                      category: w.category || 'melee',
                      proficiency: w.proficiency || 'martial',
                      mastery: w.mastery || null,
                      itemKind: w.itemKind || 'weapon',
                      subtitle: w.subtitle || '',
                      rarity: w.rarity || '',
                      requiresAttunement: Boolean(w.requiresAttunement),
                      attunementNote: w.attunementNote || '',
                      cardImage: w.cardImage || '',
                      imagePosY: typeof w.imagePosY === 'number' ? w.imagePosY : 50,
                      lore: w.lore || '',
                      quote: w.quote || '',
                      showCombatStats: w.showCombatStats !== false,
                      currentLevel: Number(w.currentLevel) || 0,
                      printUnlockedOnly: Boolean(w.printUnlockedOnly),
                      levels: Array.isArray(w.levels) ? w.levels : [],
                      charges: w.charges || null,
                      traits: Array.isArray(w.traits) ? w.traits : [],
                    });
                    onClose();
                  }
                }}
                className="w-full text-left px-4 py-2.5 hover:bg-[#e8d4a8]/60 transition-colors border-b border-[#8b6914]/15 last:border-0 flex items-center gap-3 cursor-pointer"
              >
                <WeaponIcon
                  name={w.name}
                  category={w.category}
                  className={`w-[18px] h-[18px] flex-shrink-0 ${w.category === 'ranged' ? 'text-[#1a5c8b]' : 'text-[#7a3c10]'}`}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-semibold text-[#2c1a0e] truncate">{w.name}</span>
                    {w.isCustom && activeTab !== 'modules' && (
                      <span className="text-[9px] font-bold px-1.5 py-0 rounded bg-[#1a5c2a]/15 text-[#1a5c2a] border border-[#1a5c2a]/35">
                        Propia
                      </span>
                    )}
                    {w.rarity && (
                      <span className={`text-[9px] font-bold px-1.5 py-0 rounded-full border ${RARITY_BADGE_CLS[w.rarity] || ''}`}>
                        {w.rarity}
                      </span>
                    )}
                    {(parseInt(w.magicBonus, 10) || 0) !== 0 && (
                      <span className="text-[9px] font-mono font-bold px-1.5 py-0 rounded bg-[#8b6914]/20 text-[#8b6914] border border-[#8b6914]/45">
                        {parseInt(w.magicBonus, 10) > 0 ? `+${w.magicBonus}` : w.magicBonus}
                      </span>
                    )}
                    {w.hit && (
                      <span className="text-[9px] font-mono font-bold px-1.5 py-0 rounded bg-[#1a3a6b]/12 text-[#1a3a6b] border border-[#1a3a6b]/30">
                        {w.hit} Atq
                      </span>
                    )}
                    {w.range && (
                      <span className="text-[9px] font-bold px-1.5 py-0 rounded bg-[#1a5c8b]/12 text-[#1a5c8b] border border-[#1a5c8b]/30">
                        {w.range}
                      </span>
                    )}
                  </div>
                  {w.dmg && <div className="text-[10px] text-[#6b4c2a]">{w.dmg}</div>}
                  {w.description && (
                    <div className="text-[10px] text-[#8a6d50] italic truncate">{w.description}</div>
                  )}
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <div className="flex flex-col items-end gap-1">
                    <div className="flex gap-1">
                      <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold border ${w.category === 'melee' ? 'bg-[#7a3c10]/10 text-[#7a3c10] border-[#7a3c10]/25' : 'bg-[#1a3a6b]/10 text-[#1a3a6b] border-[#1a3a6b]/25'}`}>
                        {w.category === 'melee' ? 'CaC' : 'Dist.'}
                      </span>
                      <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold border ${w.proficiency === 'simple' ? 'bg-[#1a5c2a]/10 text-[#1a5c2a] border-[#1a5c2a]/25' : 'bg-[#4a1c6b]/10 text-[#4a1c6b] border-[#4a1c6b]/25'}`}>
                        {w.proficiency === 'simple' ? 'Simple' : 'Marcial'}
                      </span>
                    </div>
                    {w.mastery && (
                      <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold border ${MASTERY_COLORS[w.mastery] || 'bg-[#e8d4a8] text-[#6b4c2a] border-[#8b6914]/25'}`}>
                        {w.mastery}
                      </span>
                    )}
                  </div>
                  {w.isCustom && (
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          setForgeTarget({
                            initialCard: { ...w, itemKind: 'weapon' },
                            scope: activeTab === 'modules' ? 'module' : 'custom',
                            moduleId: activeTab === 'modules' ? activeModule?.id : null,
                          });
                        }}
                        title="Editar arma (datos básicos, rareza, propiedades, niveles o carta)"
                        className="p-1 text-[#6b4c2a] hover:text-[#4a1c6b] rounded transition-colors"
                      >
                        <i className="ph-bold ph-pencil-simple text-xs"></i>
                      </button>
                      <button
                        type="button"
                        onClick={e => (activeTab === 'modules' ? handleDeleteFromModule(e, w) : handleDeleteCustom(e, w))}
                        title="Eliminar arma guardada"
                        className="p-1 text-[#6b4c2a] hover:text-[#7a1c1c] rounded transition-colors"
                      >
                        <i className="ph-bold ph-trash text-xs"></i>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2 border-t border-[#8b6914]/30 bg-[#e8d4a8]/50 flex items-center justify-between gap-2">
          <span className="text-[10px] text-[#6b4c2a]">
            {filtered.length} arma{filtered.length !== 1 ? 's' : ''} · Clic para equipar
          </span>
          <span className="text-[10px] text-[#8a6d50] hidden sm:inline">
            Las carpetas de módulo se comparten con Monstruos
          </span>
        </div>
      </div>

      {forgeTarget && (
        <Suspense fallback={null}>
          <ItemCardForgeModal
            initialCard={forgeTarget.initialCard}
            defaultKind="weapon"
            applyLabel={forgeTarget.scope === 'new' ? 'Equipar en ficha' : 'Guardar cambios'}
            onApply={(cardData) => {
              if (forgeTarget.scope === 'module' && forgeTarget.moduleId) {
                const res = saveWeaponToModule(cardData, forgeTarget.moduleId);
                setModules(loadWeaponModules());
                if (res) showToast(true, `"${res.entry.name}" actualizada en "${res.moduleName}"`);
              } else if (forgeTarget.scope === 'custom') {
                const res = saveWeaponToCompendium(cardData);
                setCustomWeapons(loadCustomWeapons());
                showToast(true, `"${res.entry.name}" actualizada en Mis Propios`);
              } else {
                // Brand new weapon created from picker: also refresh libraries in case user saved to folder
                setCustomWeapons(loadCustomWeapons());
                setModules(loadWeaponModules());
                onSelect(cardData);
                onClose();
              }
            }}
            onClose={() => {
              setCustomWeapons(loadCustomWeapons());
              setModules(loadWeaponModules());
              setForgeTarget(null);
            }}
          />
        </Suspense>
      )}
    </div>
  );
}

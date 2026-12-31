import { useEffect, useRef, useState } from 'react';
import { exportFullBackup, importFullBackup } from '../utils/fullBackup.js';
import {
  VTT_SHORTCUT_DEFS,
  loadVttShortcuts,
  saveVttShortcuts,
  resetVttShortcuts,
} from '../utils/vttShortcuts.js';

export default function SettingsModal({
  isDark = false,
  onToggleTheme,
  distanceUnit = 'ft',
  onSetDistanceUnit,
  autoDice = true,
  onToggleAutoDice,
  onClose,
}) {
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupStatus, setBackupStatus] = useState('');
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [vttShortcuts, setVttShortcuts] = useState(() => loadVttShortcuts());
  const [capturingShortcutId, setCapturingShortcutId] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!capturingShortcutId) return undefined;
    const onKey = (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setCapturingShortcutId(null);
        return;
      }
      if (e.key.length === 1 && /^[a-zA-Z0-9]$/.test(e.key)) {
        const key = e.key.toLowerCase();
        setVttShortcuts(prev => saveVttShortcuts({ ...prev, [capturingShortcutId]: key }));
        setCapturingShortcutId(null);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [capturingShortcutId]);

  const handleExport = async () => {
    setBackupBusy(true);
    setBackupStatus('');
    try {
      const info = await exportFullBackup();
      setBackupStatus(`Respaldo exportado (${info?.keyCount ?? 0} bloques, ${info?.imageCount ?? 0} imágenes · ${info?.sizeLabel || ''}).`);
    } catch (err) {
      setBackupStatus(`Error al exportar: ${err?.message || 'desconocido'}`);
    } finally {
      setBackupBusy(false);
    }
  };

  const handleImport = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const ok = window.confirm(
      '¿Importar este respaldo completo? Reemplazará tus módulos, mapas, personajes y sesiones actuales (tu conexión de Spotify se conservará).'
    );
    if (!ok) return;
    setBackupBusy(true);
    setBackupStatus('');
    try {
      const info = await importFullBackup(file, { preserveExistingSpotify: true });
      setBackupStatus(`Respaldo importado (${info?.keyCount ?? 0} bloques, ${info?.imageCount ?? 0} imágenes). Recargando…`);
      setTimeout(() => window.location.reload(), 900);
    } catch (err) {
      setBackupStatus(`Error al importar: ${err?.message || 'archivo inválido'}`);
      setBackupBusy(false);
    }
  };

  const cardBg = isDark
    ? 'bg-[#1c130c] border-[#8b6914]/65 text-[#f2e0b6]'
    : 'bg-[#f6eedc] border-[#8b6914]/60 text-[#2c1a0e]';
  const sectionBg = isDark
    ? 'bg-[#140d08] border-[#8b6914]/35'
    : 'bg-[#ede1c4]/85 border-[#8b6914]/35';
  const subText = isDark ? 'text-[#c9a96e]' : 'text-[#6b4c2a]';
  const headingText = isDark ? 'text-[#d4a84b]' : 'text-[#7a4a00]';

  return (
    <div
      className="fixed inset-0 z-[90] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className={`ornate-frame w-full max-w-lg rounded-2xl border-2 shadow-2xl overflow-hidden flex flex-col max-h-[90vh] ${cardBg}`}
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#2a1a0e] border-b border-[#d4a84b]/45 flex items-center justify-between gap-2 text-[#f2e0b6]">
          <div className="flex items-center gap-2">
            <i className="ph-bold ph-gear-six text-[#d4a84b] text-lg"></i>
            <h2 className="font-cinzel font-bold text-base tracking-wide">Ajustes Generales</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ajustes"
            className="p-1.5 rounded-lg text-[#c9a96e] hover:text-white hover:bg-white/10 transition-colors"
          >
            <i className="ph-bold ph-x text-sm"></i>
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto custom-scrollbar">
          {/* 1. Apariencia */}
          <div className={`rounded-xl border p-3.5 space-y-2.5 ${sectionBg}`}>
            <div className={`text-[11px] font-cinzel font-bold uppercase tracking-wider ${headingText} flex items-center gap-1.5`}>
              <i className="ph-bold ph-palette text-sm"></i>
              <span>Apariencia</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => { if (isDark && onToggleTheme) onToggleTheme(); }}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border-2 text-xs font-bold transition-all ${
                  !isDark
                    ? 'bg-[#d4a84b] border-[#8b6914] text-[#1a0e05] shadow-md'
                    : 'bg-[#24170d] border-[#8b6914]/35 text-[#c9a96e] hover:border-[#d4a84b]/60'
                }`}
              >
                <i className="ph-bold ph-sun text-base"></i>
                <span>Día (Pergamino)</span>
              </button>
              <button
                type="button"
                onClick={() => { if (!isDark && onToggleTheme) onToggleTheme(); }}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border-2 text-xs font-bold transition-all ${
                  isDark
                    ? 'bg-[#3d2512] border-[#d4a84b] text-[#f2e0b6] shadow-md'
                    : 'bg-[#faf4e8] border-[#8b6914]/35 text-[#5c3317] hover:border-[#8b6914]'
                }`}
              >
                <i className="ph-bold ph-moon-stars text-base"></i>
                <span>Noche (Grimorio)</span>
              </button>
            </div>
          </div>

          {/* 2. Reglas y Mesa */}
          <div className={`rounded-xl border p-3.5 space-y-3 ${sectionBg}`}>
            <div className={`text-[11px] font-cinzel font-bold uppercase tracking-wider ${headingText} flex items-center gap-1.5`}>
              <i className="ph-bold ph-compass-tool text-sm"></i>
              <span>Reglas y Mesa</span>
            </div>

            {/* Unidades de distancia */}
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-bold">Unidades de distancia</div>
                <div className={`text-[10.5px] ${subText}`}>
                  Afecta velocidades, alcances de conjuros y reglas del VTT.
                </div>
              </div>
              <div className="inline-flex rounded-lg border border-[#8b6914]/50 p-0.5 bg-[#1c120a]/90 text-xs font-mono font-bold flex-shrink-0">
                <button
                  type="button"
                  onClick={() => onSetDistanceUnit?.('ft')}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    distanceUnit === 'ft'
                      ? 'bg-[#d4a84b] text-[#1a0e05]'
                      : 'text-[#c9a96e] hover:text-[#f2e0b6]'
                  }`}
                >
                  Pies (ft)
                </button>
                <button
                  type="button"
                  onClick={() => onSetDistanceUnit?.('m')}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    distanceUnit === 'm'
                      ? 'bg-[#d4a84b] text-[#1a0e05]'
                      : 'text-[#c9a96e] hover:text-[#f2e0b6]'
                  }`}
                >
                  Metros (m)
                </button>
              </div>
            </div>

            <div className="border-t border-[#8b6914]/25" />

            {/* Dados automáticos */}
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-bold">Tirada automática de dados 3D</div>
                <div className={`text-[10.5px] ${subText}`}>
                  Desactívalo si tu mesa prefiere tirar dados físicos manualmente.
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleAutoDice}
                className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors flex-shrink-0 ${
                  autoDice
                    ? 'bg-[#1a5c2a] border-[#4ade80]/60 text-white'
                    : 'bg-[#2c1a0e] border-[#8b6914]/45 text-[#c9a96e]'
                }`}
              >
                {autoDice ? 'Activado' : 'Manual'}
              </button>
            </div>
          </div>

          {/* 3. Respaldo y Datos */}
          <div className={`rounded-xl border p-3.5 space-y-2.5 ${sectionBg}`}>
            <div className={`text-[11px] font-cinzel font-bold uppercase tracking-wider ${headingText} flex items-center gap-1.5`}>
              <i className="ph-bold ph-floppy-disk-back text-sm"></i>
              <span>Respaldo completo (Backup)</span>
            </div>
            <p className={`text-[11px] leading-snug ${subText}`}>
              Exporta o restaura todos tus módulos, mapas, imágenes, personajes, PNJs y estructura de escenas en un solo archivo <code>.json</code>.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={backupBusy}
                onClick={handleExport}
                className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#2c1a0e] hover:bg-[#3d2512] border border-[#d4a84b]/55 text-[#f2e0b6] text-xs font-bold transition-colors disabled:opacity-50"
              >
                <i className="ph-bold ph-download-simple text-sm text-[#d4a84b]"></i>
                <span>Exportar todo</span>
              </button>
              <button
                type="button"
                disabled={backupBusy}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#0c4a6e] hover:bg-[#075985] border border-[#38bdf8]/55 text-[#e0f2fe] text-xs font-bold transition-colors disabled:opacity-50"
              >
                <i className="ph-bold ph-upload-simple text-sm text-[#7dd3fc]"></i>
                <span>Importar backup</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                className="hidden"
                onChange={handleImport}
              />
            </div>
            {backupStatus && (
              <div className={`text-[11px] font-semibold border rounded-lg px-2.5 py-1.5 ${
                isDark
                  ? 'text-[#86efac] bg-[#14532d]/40 border-[#4ade80]/40'
                  : 'text-[#14532d] bg-[#dcfce7] border-[#16a34a]/45'
              }`}>
                {backupStatus}
              </div>
            )}
          </div>

          {/* 4. Guía rápida de atajos VTT */}
          <div className={`rounded-xl border overflow-hidden ${sectionBg}`}>
            <button
              type="button"
              onClick={() => setShowShortcuts(v => !v)}
              className={`w-full px-3.5 py-2.5 flex items-center justify-between text-[11px] font-cinzel font-bold uppercase tracking-wider ${headingText} hover:bg-black/10 transition-colors`}
            >
              <span className="flex items-center gap-1.5">
                <i className="ph-bold ph-keyboard text-sm"></i>
                <span>Atajos de teclado del VTT</span>
              </span>
              <i className={`ph-bold ${showShortcuts ? 'ph-caret-up' : 'ph-caret-down'} text-xs`}></i>
            </button>
            {showShortcuts && (
              <div className="px-3.5 pb-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-[10.5px]">
                  <span className={subText}>
                    {capturingShortcutId
                      ? 'Pulsa una letra o número (Esc cancela)…'
                      : 'Haz clic en una tecla para personalizarla.'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCapturingShortcutId(null);
                      setVttShortcuts(resetVttShortcuts());
                    }}
                    className={`text-[10px] font-bold ${headingText} hover:underline flex-shrink-0`}
                  >
                    Restaurar
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                  {VTT_SHORTCUT_DEFS.map(def => {
                    const curKey = vttShortcuts[def.id] || def.defaultKey;
                    const isCapturing = capturingShortcutId === def.id;
                    const isDuplicate = VTT_SHORTCUT_DEFS.some(o => o.id !== def.id && (vttShortcuts[o.id] || o.defaultKey) === curKey);
                    return (
                      <div key={def.id} className="flex items-center justify-between gap-2 px-2 py-1 rounded-lg bg-black/15 border border-[#8b6914]/20">
                        <span className={`truncate ${subText}`} title={`${def.group}: ${def.label}`}>
                          {def.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => setCapturingShortcutId(isCapturing ? null : def.id)}
                          title={isDuplicate ? 'Tecla duplicada con otra herramienta' : 'Clic para cambiar atajo'}
                          className={`min-w-[28px] px-1.5 py-0.5 rounded font-mono text-[10px] font-bold uppercase border transition-colors flex-shrink-0 ${
                            isCapturing
                              ? 'bg-[#d4a84b] border-[#fef08a] text-[#1a0e05] animate-pulse'
                              : isDuplicate
                                ? 'bg-[#7f1d1d]/70 border-[#f87171] text-[#fecaca]'
                                : 'bg-[#2c1a0e] hover:bg-[#422814] border-[#8b6914]/55 text-[#f2d08b]'
                          }`}
                        >
                          {isCapturing ? '…' : curKey}
                        </button>
                      </div>
                    );
                  })}
                </div>
                <div className="text-[10px] opacity-75 pt-1 border-t border-[#8b6914]/20 flex items-center justify-between">
                  <span className={subText}>Fijos: <kbd className="font-mono font-bold">M</kbd> Estructura · <kbd className="font-mono font-bold">Shift+V</kbd> Vista PJ · <kbd className="font-mono font-bold">Esc</kbd> Cerrar</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-2.5 bg-[#1c120a] border-t border-[#8b6914]/35 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-[#d4a84b] hover:bg-[#e5bd62] text-[#1a0e05] text-xs font-bold transition-colors"
          >
            Listo
          </button>
        </div>
      </div>
    </div>
  );
}

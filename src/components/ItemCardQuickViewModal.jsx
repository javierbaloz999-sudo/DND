import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import ItemCardPreview, { getVisibleCardBullets } from './ItemCardPreview.jsx';
import { DAMAGE_TYPE_STYLES } from '../constants/index.js';
import { rollDice, parseDamageFormula } from '../utils/dice.js';

function extractBulletRolls(card) {
  const bullets = getVisibleCardBullets(card).filter(b => !b.locked);
  const rolls = [];
  const seen = new Set();
  const re = /(\d+d\d+(?:\s*[+-]\s*\d+)?)/gi;
  const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const dmgTypes = Object.keys(DAMAGE_TYPE_STYLES);

  for (const b of bullets) {
    const text = b.text || '';
    if (!text) continue;
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(text)) !== null) {
      const notation = m[1].replace(/\s+/g, '').toLowerCase();
      const after = norm(text.slice(m.index + m[0].length, m.index + m[0].length + 32));
      const matchedType = dmgTypes.find(dt => after.includes(norm(dt))) || null;
      const label = b.title || 'Habilidad';
      const key = `${label}|${notation}|${matchedType || ''}`;
      if (!seen.has(key)) {
        seen.add(key);
        rolls.push({ label, notation, type: matchedType });
      }
    }
  }
  return rolls;
}

/**
 * Lightweight lightbox viewer for printable D&D 5e item & weapon cards.
 * Keeps the main combat sheet clean while exposing artwork, lore, rarity,
 * range, abilities and quick-print/PNG actions in one click.
 */
export default function ItemCardQuickViewModal({
  card,
  onClose,
  onEdit = null,
}) {
  const [exportingPng, setExportingPng] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  if (!card) return null;

  const quickRolls = extractBulletRolls(card);

  const handleExportPng = async () => {
    if (exportingPng) return;
    setExportingPng(true);
    setStatusMsg(null);
    try {
      const { exportCardAsPng } = await import('../utils/itemCardExport.js');
      await exportCardAsPng(card);
    } catch (err) {
      setStatusMsg(err?.message || 'No se pudo exportar la imagen PNG.');
    } finally {
      setExportingPng(false);
    }
  };

  const handlePrint = async () => {
    setStatusMsg(null);
    try {
      const { printCardsSheet } = await import('../utils/itemCardExport.js');
      const ok = printCardsSheet([card], {
        columns: 1,
        showCutMarks: true,
        sheetTitle: card.name || 'Carta D&D 5e',
      });
      if (!ok) setStatusMsg('Permite ventanas emergentes para abrir la vista de impresión.');
    } catch (err) {
      setStatusMsg(err?.message || 'No se pudo abrir la vista de impresión.');
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/75 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Carta de ${card.name || 'objeto'}`}
    >
      <div
        className="relative w-full max-w-[440px] max-h-[92vh] flex flex-col gap-2.5"
        onClick={e => e.stopPropagation()}
      >
        {/* Floating close button */}
        <button
          type="button"
          onClick={onClose}
          title="Cerrar (Esc)"
          aria-label="Cerrar visor de carta"
          className="absolute -top-2.5 -right-2.5 z-10 w-8 h-8 rounded-full bg-[#2c1a0e] hover:bg-[#4a2b14] text-[#f2e0b6] border border-[#d4a84b]/60 shadow-lg flex items-center justify-center transition-colors"
        >
          <i className="ph-bold ph-x text-sm"></i>
        </button>

        {/* Scrollable card preview */}
        <div className="overflow-y-auto custom-scrollbar rounded-xl pr-0.5">
          <ItemCardPreview card={card} />
        </div>

        {/* Optional quick-roll bar for dice formulas inside card abilities */}
        {quickRolls.length > 0 && (
          <div className="flex items-center gap-1.5 flex-wrap justify-center px-2 py-1.5 rounded-lg bg-[#1d140d]/90 border border-[#d4a84b]/35">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#d4b87a] mr-0.5">
              Tiradas:
            </span>
            {quickRolls.map((r, ri) => {
              const style = r.type ? DAMAGE_TYPE_STYLES[r.type] : null;
              const comps = r.type ? parseDamageFormula(`${r.notation} ${r.type}`) : null;
              return (
                <button
                  key={ri}
                  type="button"
                  onClick={() => rollDice(
                    r.notation,
                    `${r.label} — ${card.name || 'Arma'}`,
                    null,
                    comps && comps.length > 0 ? comps : null
                  )}
                  title={`Tirar ${r.notation}${r.type ? ` (${r.type})` : ''}`}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border transition-transform active:scale-95 hover:brightness-110"
                  style={style ? {
                    color: '#f9f1de',
                    backgroundColor: `${style.color}40`,
                    borderColor: `${style.color}aa`,
                  } : {
                    color: '#f2e0b6',
                    backgroundColor: 'rgba(139,105,20,0.3)',
                    borderColor: 'rgba(212,168,75,0.55)',
                  }}
                >
                  <i className={`ph-bold ${style?.icon || 'ph-dice-six'} text-xs`}></i>
                  <span>{r.label}:</span>
                  <span className="font-mono">{r.notation}{r.type ? ` ${r.type}` : ''}</span>
                </button>
              );
            })}
          </div>
        )}

        {statusMsg && (
          <p className="text-center text-[11px] font-semibold text-[#f8b4b4] bg-[#2c1111]/90 border border-[#7a1c1c] rounded-lg px-2.5 py-1">
            {statusMsg}
          </p>
        )}

        {/* Compact footer toolbar */}
        <div className="flex items-center justify-center gap-2 flex-wrap">
          {onEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#4a1c6b] hover:bg-[#5e2687] text-[#f2e0b6] border border-[#cfa0ff]/35 text-xs font-bold shadow transition-colors"
            >
              <i className="ph-bold ph-pencil-simple text-xs"></i>
              Editar
            </button>
          )}
          <button
            type="button"
            onClick={handleExportPng}
            disabled={exportingPng}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2c1a0e] hover:bg-[#3f2615] text-[#f2e0b6] border border-[#d4a84b]/45 text-xs font-bold shadow transition-colors disabled:opacity-50"
          >
            <i className={`ph-bold ${exportingPng ? 'ph-spinner animate-spin' : 'ph-image'} text-xs`}></i>
            PNG
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2c1a0e] hover:bg-[#3f2615] text-[#f2e0b6] border border-[#d4a84b]/45 text-xs font-bold shadow transition-colors"
          >
            <i className="ph-bold ph-printer text-xs"></i>
            Imprimir
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

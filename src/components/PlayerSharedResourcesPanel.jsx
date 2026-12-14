import { useState } from 'react';
import { RESOURCE_TYPES, DESCRIPTION_SUBTYPES } from '../hooks/useModules.js';
import { hasCustomMapConfig } from '../utils/mapGrid.js';
import MapCanvasView from './modules/MapCanvasView.jsx';

const TYPE_META = Object.fromEntries(RESOURCE_TYPES.map(t => [t.id, t]));
const SUBTYPE_META = Object.fromEntries(DESCRIPTION_SUBTYPES.map(s => [s.id, s]));

export function SharedResourceModal({ resource, onClose }) {
  const [zoomed, setZoomed] = useState(false);
  if (!resource) return null;

  const meta = TYPE_META[resource.type] || TYPE_META.description;
  const useInteractiveMap = Boolean(
    resource.imageSrc && (resource.type === 'map' || hasCustomMapConfig(resource.mapConfig))
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-2 sm:p-5"
      onClick={onClose}
    >
      <div
        className={`bg-[#faf4e8] border-2 border-[#8b6914] rounded-xl w-full max-h-[92vh] overflow-y-auto custom-scrollbar p-4 sm:p-5 shadow-2xl flex flex-col gap-3 ${
          useInteractiveMap ? 'max-w-5xl' : 'max-w-2xl'
        }`}
        onClick={e => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2 border-b border-[#8b6914]/25 pb-2.5">
          <div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className={`text-[9px] font-bold px-2 py-0.5 rounded border inline-flex items-center gap-1 ${meta.badgeCls}`}>
                <i className={`ph-bold ${meta.icon}`}></i>
                {meta.label}
              </span>
              {resource.type === 'description' && SUBTYPE_META[resource.subtype] && (
                <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-[#8b6914]/15 text-[#6b4c2a]">
                  {SUBTYPE_META[resource.subtype].label}
                </span>
              )}
            </div>
            <h3 className="font-cinzel font-bold text-lg text-[#2c1a0e] mt-1">
              {resource.title || 'Recurso del DM'}
            </h3>
            {resource.role && (
              <p className="text-xs font-semibold text-[#4a1c6b]">{resource.role}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#6b4c2a] hover:text-[#2c1a0e] p-1"
            title="Cerrar"
          >
            <i className="ph-bold ph-x text-lg"></i>
          </button>
        </div>

        {resource.imageSrc && (
          useInteractiveMap ? (
            <div className="h-[62vh] min-h-[340px]">
              <MapCanvasView
                src={resource.imageSrc}
                mapConfig={resource.mapConfig || null}
                alt={resource.title || 'Mapa compartido'}
                title={resource.title || 'mapa'}
                interactive={true}
                showDownload={true}
              />
            </div>
          ) : (
            <div className="rounded-lg overflow-hidden border border-[#8b6914]/30 bg-[#1a120b]/10">
              <img
                src={resource.imageSrc}
                alt={resource.title || 'Recurso compartido'}
                onClick={() => setZoomed(z => !z)}
                className={`w-full object-contain cursor-zoom-in transition-all ${
                  zoomed ? 'max-h-none' : 'max-h-[55vh]'
                }`}
              />
              <div className="text-[10px] text-center text-[#6b4c2a] py-1 bg-[#f0e6cc]/70">
                Toca la imagen para {zoomed ? 'ajustar a pantalla' : 'ampliar'}
              </div>
            </div>
          )
        )}

        {resource.content && (
          <div
            className={`p-3.5 rounded-lg text-sm text-[#2c1a0e] leading-relaxed whitespace-pre-wrap ${
              resource.type === 'description'
                ? 'bg-[#f5ead4] border-l-4 border-[#8b6914] italic'
                : 'bg-white/80 border border-[#8b6914]/20'
            }`}
          >
            {resource.content}
          </div>
        )}

        {resource.dialogue && (
          <div className="p-3.5 rounded-lg bg-[#f5ead4]/80 border border-[#4a1c6b]/25 text-sm text-[#2c1a0e] italic whitespace-pre-wrap">
            {resource.dialogue}
          </div>
        )}
      </div>
    </div>
  );
}

export default function PlayerSharedResourcesPanel({ resources = [], onOpenResource }) {
  if (resources.length === 0) {
    return (
      <div className="py-8 text-center">
        <i className="ph-bold ph-scroll text-3xl text-[#8b6914]/40 mb-2 block"></i>
        <p className="text-xs font-semibold text-[#6b4c2a]">
          El DM todavía no ha compartido recursos contigo en esta sesión.
        </p>
        <p className="text-[11px] text-[#8b6914] mt-1">
          Cuando te envíe un mapa, pista, retrato o descripción, aparecerá aquí al instante.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
      {resources.map(res => {
        const meta = TYPE_META[res.type] || TYPE_META.description;
        return (
          <button
            key={res.id}
            type="button"
            onClick={() => onOpenResource(res)}
            className="text-left bg-[#faf4e8] hover:bg-[#f0e6cc] border border-[#8b6914]/30 rounded-xl overflow-hidden shadow-sm transition-colors flex flex-col"
          >
            {res.imageSrc && (
              <div className="w-full h-36 bg-[#1a120b]/10 overflow-hidden border-b border-[#8b6914]/20 flex items-center justify-center">
                {hasCustomMapConfig(res.mapConfig) ? (
                  <MapCanvasView
                    src={res.imageSrc}
                    mapConfig={res.mapConfig}
                    alt={res.title || 'Recurso'}
                    maxHeightClass="max-h-36"
                  />
                ) : (
                  <img
                    src={res.imageSrc}
                    alt={res.title || 'Recurso'}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
            )}
            <div className="p-3 flex flex-col gap-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border inline-flex items-center gap-1 ${meta.badgeCls}`}>
                  <i className={`ph-bold ${meta.icon} text-[10px]`}></i>
                  {meta.label}
                </span>
                {res.type === 'description' && SUBTYPE_META[res.subtype] && (
                  <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-[#8b6914]/10 text-[#6b4c2a]">
                    {SUBTYPE_META[res.subtype].label}
                  </span>
                )}
              </div>
              <div className="font-cinzel font-bold text-sm text-[#2c1a0e] truncate">
                {res.title || 'Recurso del DM'}
              </div>
              {res.role && (
                <div className="text-[10px] font-semibold text-[#4a1c6b] truncate">
                  {res.role}
                </div>
              )}
              {res.content && (
                <p className="text-[11px] text-[#6b4c2a] line-clamp-2">
                  {res.content}
                </p>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}

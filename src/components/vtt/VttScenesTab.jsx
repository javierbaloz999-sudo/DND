import { useState } from 'react';

export default function VttScenesTab({
  allMaps = [],
  selectedMapId = null,
  liveMapId = null,
  sessionActive = false,
  publishing = false,
  onSelectDmMap,
  onTogglePlayersMap,
}) {
  const [search, setSearch] = useState('');

  const filtered = allMaps.filter(m => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      (m.title || '').toLowerCase().includes(q) ||
      (m.moduleName || '').toLowerCase().includes(q)
    );
  });

  const dmMap = allMaps.find(m => m.id === selectedMapId);
  const playersMap = allMaps.find(m => m.id === liveMapId);
  const isPreparingDifferentScene = Boolean(
    sessionActive && liveMapId && selectedMapId && liveMapId !== selectedMapId
  );

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header */}
      <div className="px-3 py-2 border-b border-[#8b6914]/30 flex items-center justify-between gap-2 flex-shrink-0">
        <div className="flex items-center gap-1.5">
          <i className="ph-bold ph-images text-[#d4a84b] text-sm"></i>
          <span className="font-cinzel font-bold text-xs text-[#f2e0b6]">Escenas</span>
          <span className="text-[10px] text-[#a08060]">({allMaps.length})</span>
        </div>
        <span className="text-[9px] text-[#a08060]" title="Los mapas vienen automáticamente de la pestaña Módulos">
          Desde Módulos
        </span>
      </div>

      {/* Search */}
      <div className="p-2.5 border-b border-[#8b6914]/20 flex-shrink-0 space-y-2">
        <div className="relative">
          <i className="ph-bold ph-magnifying-glass text-[#8b6914] text-xs absolute left-2.5 top-1/2 -translate-y-1/2"></i>
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar escenas..."
            className="w-full bg-[#22160c] border border-[#8b6914]/40 rounded-lg pl-7 pr-2.5 py-1.5 text-xs text-[#f2e0b6] placeholder-[#8b6914] focus:outline-none focus:border-[#d4a84b]"
          />
        </div>

        {/* Independent DM vs Players banner */}
        {isPreparingDifferentScene && (
          <div className="rounded-lg bg-[#7a3c10]/30 border border-[#d4a84b]/45 px-2.5 py-1.5 text-[10px] text-[#f2e0b6] leading-snug">
            <div className="font-bold text-[#f2d08b] flex items-center gap-1">
              <i className="ph-bold ph-eye-slash text-xs"></i>
              Preparando escena en privado
            </div>
            <div className="text-[#c9a96e] mt-0.5">
              Tú ves <strong>{dmMap?.title || 'Mapa'}</strong> · Jugadores ven <strong>{playersMap?.title || 'Mapa'}</strong>.
            </div>
          </div>
        )}

        {!sessionActive && (
          <div className="text-[10px] text-[#a08060] leading-snug">
            Inicia una <strong>Sesión Online</strong> para proyectar escenas a los jugadores con el botón de grupo.
          </div>
        )}
      </div>

      {/* Scenes list */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-2.5 space-y-2 min-h-0">
        {filtered.length === 0 ? (
          <div className="py-10 text-center px-3">
            <i className="ph-bold ph-map-trifold text-2xl text-[#8b6914]/50 mb-1.5 block"></i>
            <p className="text-xs text-[#c9a96e]">
              {allMaps.length === 0
                ? 'No hay mapas en tu Módulo todavía.'
                : 'No se encontraron escenas con ese nombre.'}
            </p>
            {allMaps.length === 0 && (
              <p className="text-[10px] text-[#8b6914] mt-1">
                Ve a la pestaña Módulos &gt; Recursos y crea un Mapa / Plano para que aparezca aquí.
              </p>
            )}
          </div>
        ) : (
          filtered.map(map => {
            const isDmActive = map.id === selectedMapId;
            const isPlayersActive = Boolean(sessionActive && liveMapId === map.id);

            return (
              <div
                key={map.id}
                className={`rounded-xl border p-2.5 transition-colors flex items-center justify-between gap-2 ${
                  isDmActive || isPlayersActive
                    ? 'bg-[#2a1c10] border-[#d4a84b]/55 shadow-sm'
                    : 'bg-[#1c120a]/90 border-[#8b6914]/30 hover:border-[#8b6914]/55'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="font-cinzel font-bold text-xs text-[#f2e0b6] truncate">
                    {map.title || 'Escena sin título'}
                  </div>
                  <div className="text-[9.5px] text-[#a08060] truncate mt-0.5">
                    {map.moduleName || 'Módulo'}
                  </div>
                </div>

                {/* AboveVTT-style independent DM & Players toggles */}
                <div className="flex items-center gap-1.5 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelectDmMap?.(map.id)}
                    title={
                      isDmActive
                        ? 'Escena activa en tu pantalla de DM'
                        : 'Ver y preparar esta escena solo en tu pantalla de DM'
                    }
                    className={`px-2 py-1 rounded-md text-[10px] font-black tracking-wide transition-colors border ${
                      isDmActive
                        ? 'bg-[#b91c1c] border-[#f87171]/60 text-white shadow'
                        : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#8b6914]/45 text-[#c9a96e]'
                    }`}
                  >
                    DM
                  </button>

                  <button
                    type="button"
                    disabled={!sessionActive || publishing}
                    onClick={() => onTogglePlayersMap?.(map)}
                    title={
                      !sessionActive
                        ? 'Inicia una Sesión Online para proyectar a los jugadores'
                        : isPlayersActive
                        ? 'Visible para los jugadores (clic para ocultar proyección)'
                        : 'Mostrar esta escena a todos los jugadores ahora'
                    }
                    className={`px-2 py-1 rounded-md text-xs font-bold transition-colors border disabled:opacity-35 ${
                      isPlayersActive
                        ? 'bg-[#b91c1c] border-[#f87171]/60 text-white shadow'
                        : 'bg-[#2c1a0e] hover:bg-[#3d2512] border-[#8b6914]/45 text-[#c9a96e]'
                    }`}
                  >
                    <i className="ph-bold ph-users-three"></i>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Legend footer */}
      <div className="px-3 py-2 border-t border-[#8b6914]/25 bg-[#140d07]/80 text-[9.5px] text-[#a08060] flex items-center justify-between gap-2 flex-shrink-0">
        <span><strong className="text-[#f87171]">DM</strong> = Tu vista</span>
        <span><i className="ph-bold ph-users-three text-[#f87171]"></i> = Vista jugadores</span>
      </div>
    </div>
  );
}

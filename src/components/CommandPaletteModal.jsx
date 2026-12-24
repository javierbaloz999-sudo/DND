import { useEffect, useMemo, useRef, useState } from 'react';
import { loadMusicMoods, loadSpotifyAuth, parseSpotifyInput, playSpotifyUri } from '../utils/spotifyService.js';

const MODULES_KEY = 'dndTracker_Modules';
const NPCS_KEY = 'dndTracker_NPCs';

function loadAllMapsAndDescs() {
  try {
    const raw = localStorage.getItem(MODULES_KEY);
    if (!raw) return { maps: [], descs: [] };
    const parsed = JSON.parse(raw);
    const list = Array.isArray(parsed) ? parsed : (parsed?.modules || []);
    const maps = [];
    const descs = [];
    for (const mod of list) {
      for (const r of (mod?.resources || [])) {
        if (!r?.id) continue;
        if (r.type === 'map') {
          maps.push({ id: r.id, title: r.title || 'Mapa sin título', moduleName: mod.name || 'Módulo' });
        } else {
          descs.push({ id: r.id, title: r.title || 'Recurso', moduleName: mod.name || 'Módulo' });
        }
      }
    }
    return { maps, descs };
  } catch {
    return { maps: [], descs: [] };
  }
}

function loadNpcsList() {
  try {
    const raw = localStorage.getItem(NPCS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export default function CommandPaletteModal({
  creatures = [],
  onSelectView,
  onOpenMap,
  onOpenCreature,
  onOpenShop,
  onOpenTokenPrint,
  onOpenEncounterGenerator,
  onToggleMusic,
  onClose,
}) {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const allItems = useMemo(() => {
    const items = [];

    // 1. Quick navigation & tools
    items.push(
      { id: 'nav_modules', group: 'Navegación', label: 'Ir a Módulos', sub: 'Sesiones, personajes y recursos', icon: 'ph-books', color: '#d4a84b', run: () => onSelectView?.('modules') },
      { id: 'nav_vtt', group: 'Navegación', label: 'Ir al Tablero VTT', sub: 'Mapa táctico interactivo', icon: 'ph-map-trifold', color: '#4ade80', run: () => onSelectView?.('map') },
      { id: 'nav_npcs', group: 'Navegación', label: 'Ir a PNJs', sub: 'Roster y pistas de PNJs', icon: 'ph-users', color: '#f59e0b', run: () => onSelectView?.('npcs') },
      { id: 'nav_tools', group: 'Navegación', label: 'Ir a Herramientas', sub: 'Combate, sesión online y utilidades', icon: 'ph-toolbox', color: '#c9a96e', run: () => onSelectView?.('combat') },
    );

    if (onOpenShop) {
      items.push({ id: 'tool_shop', group: 'Herramientas', label: 'Abrir Tienda', sub: 'Precios dinámicos y entrega a jugadores', icon: 'ph-storefront', color: '#fbbf24', run: () => onOpenShop() });
    }
    if (onOpenEncounterGenerator) {
      items.push({ id: 'tool_encounter_gen', group: 'Herramientas', label: 'Taller de Encuentros Tácticos', sub: 'Mecánicas BG3/DOS2 · Peligros · Inyectar acciones', icon: 'ph-compass-tool', color: '#f97316', run: () => onOpenEncounterGenerator() });
    }
    if (onOpenTokenPrint) {
      items.push({ id: 'tool_tokens', group: 'Herramientas', label: 'Imprimir Peanas (1:1)', sub: 'Generador de hojas de tokens físicos', icon: 'ph-printer', color: '#34d399', run: () => onOpenTokenPrint() });
    }
    if (onToggleMusic) {
      items.push({ id: 'tool_music', group: 'Herramientas', label: 'DJ del DM · Spotify', sub: 'Abrir / cerrar reproductor de música', icon: 'ph-music-notes', color: '#1db954', run: () => onToggleMusic() });
    }

    // 2. Maps from Modules
    const { maps } = loadAllMapsAndDescs();
    maps.forEach(m => {
      items.push({
        id: `map_${m.id}`,
        group: 'Mapas (VTT)',
        label: m.title,
        sub: m.moduleName,
        icon: 'ph-map-pin-area',
        color: '#38bdf8',
        run: () => onOpenMap?.(m.id),
      });
    });

    // 3. Creatures / PJs
    (creatures || []).forEach(c => {
      const isPj = c.type === 'player';
      items.push({
        id: `cr_${c.id}`,
        group: isPj ? 'Personajes (PJs)' : 'Criaturas en Combate',
        label: c.name || 'Sin nombre',
        sub: isPj
          ? `${c.characterClass || 'PJ'}${c.characterLevel ? ` Nv.${c.characterLevel}` : ''} · PG ${c.currentHp ?? 0}/${c.maxHp ?? 0}`
          : `CA ${c.ac || '—'} · PG ${c.currentHp ?? 0}/${c.maxHp ?? 0}`,
        icon: isPj ? 'ph-user-circle' : 'ph-skull',
        color: isPj ? '#38bdf8' : '#f87171',
        run: () => onOpenCreature?.(c.id),
      });
    });

    // 4. NPCs
    loadNpcsList().forEach(n => {
      const tagStr = Array.isArray(n.tags) ? n.tags.join(', ') : '';
      items.push({
        id: `npc_${n.id}`,
        group: 'PNJs',
        label: n.name || 'PNJ',
        sub: [n.role || n.race || tagStr, n.location || n.voiceRef].filter(Boolean).join(' · ') || 'Ir a PNJs',
        icon: 'ph-chats-circle',
        color: '#fbbf24',
        run: () => onSelectView?.('npcs'),
      });
    });

    // 5. Spotify Moods
    const spotifyConnected = Boolean(loadSpotifyAuth()?.accessToken);
    loadMusicMoods().forEach(m => {
      const parsed = parseSpotifyInput(m.spotifyUrl || m.uri || '');
      items.push({
        id: `mood_${m.id}`,
        group: 'Música (Spotify)',
        label: `${m.icon ? `${m.icon} ` : ''}${m.label}`,
        sub: spotifyConnected && parsed?.uri ? 'Reproducir ahora en Spotify' : 'Abrir DJ de Spotify',
        icon: 'ph-music-note',
        color: '#1db954',
        run: () => {
          if (spotifyConnected && parsed?.uri) {
            playSpotifyUri(parsed.uri, '', true).catch(() => onToggleMusic?.());
          } else {
            onToggleMusic?.();
          }
        },
      });
    });

    return items;
  }, [creatures, onSelectView, onOpenMap, onOpenCreature, onOpenShop, onOpenEncounterGenerator, onOpenTokenPrint, onToggleMusic]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems.slice(0, 14);
    return allItems
      .filter(it =>
        it.label.toLowerCase().includes(q) ||
        (it.sub || '').toLowerCase().includes(q) ||
        it.group.toLowerCase().includes(q)
      )
      .slice(0, 16);
  }, [allItems, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  const executeItem = (item) => {
    if (!item) return;
    onClose?.();
    item.run?.();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose?.();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx(i => (filtered.length ? (i + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx(i => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      executeItem(filtered[activeIdx]);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[95] bg-black/70 backdrop-blur-sm flex items-start justify-center pt-[12vh] p-4"
      onClick={onClose}
    >
      <div
        className="ornate-frame w-full max-w-xl rounded-2xl bg-[#18100a] border-2 border-[#d4a84b]/75 text-[#f2e0b6] shadow-2xl overflow-hidden flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        {/* Search Input */}
        <div className="px-4 py-3 border-b border-[#8b6914]/40 flex items-center gap-2.5 bg-[#22150c]">
          <i className="ph-bold ph-magnifying-glass text-[#d4a84b] text-lg flex-shrink-0"></i>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Buscar mapa, PJ, PNJ, mood de Spotify o herramienta..."
            className="flex-1 bg-transparent text-sm font-semibold text-[#f2e0b6] placeholder-[#a08060] focus:outline-none"
          />
          <kbd className="px-1.5 py-0.5 rounded bg-[#140d07] border border-[#8b6914]/50 font-mono text-[10px] text-[#c9a96e]">
            Esc
          </kbd>
        </div>

        {/* Results */}
        <div className="max-h-[54vh] overflow-y-auto custom-scrollbar p-2 space-y-0.5">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#a08060]">
              Sin resultados para «{query}».
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isSelected = idx === activeIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => executeItem(item)}
                  className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-xl text-left transition-colors ${
                    isSelected
                      ? 'bg-[#3d2512] border border-[#d4a84b]/60 text-white'
                      : 'border border-transparent hover:bg-[#24170d] text-[#f2e0b6]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <i className={`ph-bold ${item.icon} text-base flex-shrink-0`} style={{ color: item.color }}></i>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold truncate">{item.label}</div>
                      {item.sub && (
                        <div className="text-[10px] text-[#a08060] truncate">{item.sub}</div>
                      )}
                    </div>
                  </div>
                  <span className="text-[9.5px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#140d07]/80 border border-[#8b6914]/35 text-[#c9a96e] flex-shrink-0">
                    {item.group}
                  </span>
                </button>
              );
            })
          )}
        </div>

        {/* Footer hints */}
        <div className="px-4 py-2 bg-[#120b06] border-t border-[#8b6914]/30 text-[10px] text-[#a08060] flex items-center justify-between">
          <span>↑↓ navegar · Enter abrir</span>
          <span>Atajo global: Ctrl + K</span>
        </div>
      </div>
    </div>
  );
}

import { useState, useEffect, useMemo } from 'react';
import { SHOP_ITEMS, SERVICES } from '../../data/shopItems.js';
import { loadGeneralCollection, formatCopperPrice } from '../../utils/generalResourcesStore.js';

const TYPE_LABELS = {
  map:         { label: 'Mapa / Escenario',  icon: 'ph-map-trifold'     },
  item:        { label: 'Objeto / Tesoro',   icon: 'ph-backpack'        },
  hazard:      { label: 'Peligro / Trampa',  icon: 'ph-warning-octagon' },
  description: { label: 'Lore / Pista',      icon: 'ph-scroll'          },
  encounter:   { label: 'Encuentro',         icon: 'ph-swords'          },
  monster:     { label: 'Monstruo (Legado)', icon: 'ph-skull'           },
};

const PAGE_SIZE = 35;

export default function SessionResourceAddModal({
  type = 'description',
  sessionNumber = 1,
  moduleResources = [],
  sessionLinkedIds = new Set(),
  onCreateBlank,
  onImportFromModule,
  onImportFromGeneral,
  onClose,
}) {
  const [sourceTab, setSourceTab] = useState('module'); // 'module' | 'general'
  const [itemSubTab, setItemSubTab] = useState('shop'); // 'shop' | 'services' | 'magic' | 'spells' | 'custom'
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);

  // Lazy-loaded compendium data for General tab
  const [monstersData, setMonstersData] = useState(null);
  const [magicData, setMagicData] = useState(null);
  const [spellsData, setSpellsData] = useState(null);
  const [loading, setLoading] = useState(false);

  const customCollection = useMemo(() => loadGeneralCollection(), []);
  const meta = TYPE_LABELS[type] || TYPE_LABELS.description;

  useEffect(() => {
    setLimit(PAGE_SIZE);
  }, [sourceTab, itemSubTab, search, type]);

  useEffect(() => {
    if (sourceTab !== 'general') return;
    let cancelled = false;
    if (type === 'monster' && monstersData === null) {
      setLoading(true);
      Promise.all([
        import('../../data/monsters.json'),
        import('../../utils/customMonsters.js').catch(() => ({ loadCustomMonsters: () => [] })),
      ])
        .then(([mod, customMod]) => {
          if (cancelled) return;
          const base = Array.isArray(mod.default) ? mod.default : [];
          const custom = typeof customMod.loadCustomMonsters === 'function' ? customMod.loadCustomMonsters() : [];
          setMonstersData([...custom, ...base]);
        })
        .catch(() => { if (!cancelled) setMonstersData([]); })
        .finally(() => { if (!cancelled) setLoading(false); });
    } else if (type === 'item' && itemSubTab === 'magic' && magicData === null) {
      setLoading(true);
      import('../../data/open5e_magicitems.json')
        .then(mod => { if (!cancelled) setMagicData(Array.isArray(mod.default) ? mod.default : []); })
        .catch(() => { if (!cancelled) setMagicData([]); })
        .finally(() => { if (!cancelled) setLoading(false); });
    } else if (type === 'item' && itemSubTab === 'spells' && spellsData === null) {
      setLoading(true);
      import('../../data/spells.json')
        .then(mod => {
          if (cancelled) return;
          const arr = Object.entries(mod.default || {}).map(([name, info]) => ({ name, ...(info || {}) }));
          setSpellsData(arr);
        })
        .catch(() => { if (!cancelled) setSpellsData([]); })
        .finally(() => { if (!cancelled) setLoading(false); });
    }
    return () => { cancelled = true; };
  }, [sourceTab, type, itemSubTab, monstersData, magicData, spellsData]);

  const q = search.trim().toLowerCase();

  const moduleMatches = useMemo(() => {
    return (moduleResources || [])
      .filter(r => r.type === type)
      .filter(r => {
        if (!q) return true;
        return (
          (r.title || '').toLowerCase().includes(q) ||
          (r.content || '').toLowerCase().includes(q) ||
          (r.tags || '').toLowerCase().includes(q)
        );
      });
  }, [moduleResources, type, q]);

  const generalMatches = useMemo(() => {
    const customOfType = customCollection
      .filter(r => r.type === type)
      .filter(r => !q || (r.title || '').toLowerCase().includes(q) || (r.content || '').toLowerCase().includes(q))
      .map(r => ({
        key: `col:${r.id}`,
        title: r.title || 'Sin título',
        badge: 'Propio',
        subline: r.price || (r.cr ? `VD ${r.cr}` : r.tags || ''),
        preview: (r.content || '').slice(0, 100),
        payload: { ...r, sourceCompendiumId: `col:${r.id}` },
      }));

    if (type === 'monster') {
      const base = (monstersData || [])
        .filter(m => !q || (m.name || '').toLowerCase().includes(q) || (m.monsterType || '').toLowerCase().includes(q) || String(m.cr || '').toLowerCase().includes(q))
        .map((m, idx) => ({
          key: `monster:${m.name}:${idx}`,
          title: m.name || 'Monstruo',
          badge: m.cr !== undefined ? `VD ${m.cr}` : 'Monstruo',
          subline: `CA ${m.ac || 10} · PV ${m.hp || 1}${m.monsterType ? ` · ${m.monsterType}` : ''}`,
          preview: (m.weapons || []).slice(0, 2).map(w => w.name).filter(Boolean).join(', '),
          payload: {
            type: 'monster',
            title: m.name || 'Monstruo',
            cr: m.cr !== undefined ? String(m.cr) : '',
            ac: m.ac !== undefined ? String(m.ac) : '',
            hp: m.hp !== undefined ? String(m.hp) : '',
            monsterType: m.monsterType || '',
            content: (m.weapons || []).map(w => `${w.name}${w.hit ? ` (${w.hit})` : ''}${w.dmg ? `: ${w.dmg}` : ''}`).join('\n'),
            tags: [m.monsterType, m.cr !== undefined ? `VD ${m.cr}` : ''].filter(Boolean).join(', '),
            sourceCompendiumId: `monster:${m.name}`,
          },
        }));
      return [...customOfType, ...base];
    }

    if (type === 'item') {
      if (itemSubTab === 'custom') return customOfType;
      if (itemSubTab === 'shop' || itemSubTab === 'services') {
        const list = itemSubTab === 'services' ? SERVICES : SHOP_ITEMS;
        return list
          .filter(it => !q || (it.name || '').toLowerCase().includes(q) || (it.category || '').toLowerCase().includes(q) || (it.desc || '').toLowerCase().includes(q))
          .map((it, idx) => {
            const priceStr = formatCopperPrice(it.basePrice);
            return {
              key: `${itemSubTab}:${it.name}:${idx}`,
              title: it.name,
              badge: priceStr || it.category,
              subline: it.category,
              preview: it.desc || '',
              payload: {
                type: 'item',
                title: it.name,
                itemCategory: it.category || 'Equipo',
                price: priceStr,
                content: it.desc || '',
                tags: it.category || '',
                sourceCompendiumId: `${itemSubTab}:${it.name}`,
              },
            };
          });
      }
      if (itemSubTab === 'magic') {
        return (magicData || [])
          .filter(it => !q || (it.name || '').toLowerCase().includes(q) || (it.rarity || '').toLowerCase().includes(q))
          .map((it, idx) => ({
            key: `magic:${it.slug || it.name}:${idx}`,
            title: it.name || 'Objeto mágico',
            badge: it.rarity || 'Mágico',
            subline: it.type || '',
            preview: (it.desc || '').slice(0, 100),
            payload: {
              type: 'item',
              title: it.name || 'Objeto mágico',
              itemCategory: it.type || 'Objeto mágico',
              rarity: it.rarity || '',
              price: it.cost || '',
              content: it.desc || '',
              tags: [it.type, it.rarity].filter(Boolean).join(', '),
              sourceCompendiumId: `magic:${it.slug || it.name}`,
            },
          }));
      }
      if (itemSubTab === 'spells') {
        return (spellsData || [])
          .filter(sp => !q || (sp.name || '').toLowerCase().includes(q) || (sp.school || '').toLowerCase().includes(q))
          .map((sp, idx) => {
            const lvl = sp.level === 0 ? 'Truco' : `Nv. ${sp.level ?? '?'}`;
            return {
              key: `spell:${sp.name}:${idx}`,
              title: sp.name,
              badge: lvl,
              subline: [sp.school, sp.castingTime, sp.range].filter(Boolean).join(' · '),
              preview: (sp.description || '').slice(0, 100),
              payload: {
                type: 'item',
                title: sp.name,
                itemCategory: `Conjuro (${lvl})`,
                content: sp.description || '',
                tags: [sp.school, lvl].filter(Boolean).join(', '),
                sourceCompendiumId: `spell:${sp.name}`,
              },
            };
          });
      }
    }

    return customOfType;
  }, [customCollection, type, itemSubTab, q, monstersData, magicData, spellsData]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#faf4e8] border-2 border-[#8b6914] rounded-xl max-w-2xl w-full max-h-[86vh] flex flex-col overflow-hidden shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 bg-[#f0e6cc] border-b border-[#8b6914]/30 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <i className={`ph-bold ${meta.icon} text-[#8b6914] text-lg`}></i>
            <div className="min-w-0">
              <h3 className="font-cinzel font-bold text-sm text-[#2c1a0e] truncate">
                Añadir {meta.label} a Sesión #{sessionNumber}
              </h3>
              <p className="text-[10.5px] text-[#6b4c2a]">
                Crea uno nuevo desde cero o impórtalo del Módulo / Recursos Generales para editarlo.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#6b4c2a] hover:text-[#2c1a0e] p-1"
          >
            <i className="ph-bold ph-x text-lg"></i>
          </button>
        </div>

        {/* Action bar: Create New + Source Tabs */}
        <div className="p-3 border-b border-[#8b6914]/25 bg-[#f0e6cc]/55 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 bg-[#faf4e8] p-0.5 rounded-lg border border-[#8b6914]/30">
              <button
                type="button"
                onClick={() => setSourceTab('module')}
                className={`text-xs font-bold px-3 py-1.5 rounded-md transition-colors flex items-center gap-1.5 ${
                  sourceTab === 'module'
                    ? 'bg-[#8b6914] text-[#faf4e8]'
                    : 'text-[#6b4c2a] hover:bg-[#e8d4a8]'
                }`}
              >
                <i className="ph-bold ph-package text-xs"></i>
                <span>Del Módulo ({moduleMatches.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setSourceTab('general')}
                className={`text-xs font-bold px-3 py-1.5 rounded-md transition-colors flex items-center gap-1.5 ${
                  sourceTab === 'general'
                    ? 'bg-[#3d2512] text-[#f2c96d]'
                    : 'text-[#6b4c2a] hover:bg-[#e8d4a8]'
                }`}
              >
                <i className="ph-bold ph-books text-xs"></i>
                <span>De Generales</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => onCreateBlank?.(type)}
              className="text-xs font-bold bg-[#1a5c2a] hover:bg-[#134520] text-[#faf4e8] px-3.5 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 shadow-sm"
            >
              <i className="ph-bold ph-plus-circle text-sm"></i>
              <span>Crear nuevo desde cero</span>
            </button>
          </div>

          {sourceTab === 'general' && type === 'item' && (
            <div className="flex flex-wrap gap-1">
              {[
                { id: 'shop',     label: 'Tienda (Equipo)' },
                { id: 'services', label: 'Servicios / Posada' },
                { id: 'magic',    label: 'Objetos Mágicos' },
                { id: 'spells',   label: 'Conjuros' },
                { id: 'custom',   label: 'Mis Propios' },
              ].map(st => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setItemSubTab(st.id)}
                  className={`text-[10px] font-bold px-2.5 py-1 rounded-md border ${
                    itemSubTab === st.id
                      ? 'bg-[#8b6914] text-[#faf4e8] border-[#8b6914]'
                      : 'bg-[#faf4e8] text-[#6b4c2a] border-[#8b6914]/25 hover:bg-[#e8d4a8]'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          )}

          <div className="relative">
            <i className="ph-bold ph-magnifying-glass text-[#8b6914] text-xs absolute left-2.5 top-1/2 -translate-y-1/2"></i>
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder={`Buscar ${meta.label.toLowerCase()}...`}
              className="w-full text-xs bg-[#faf4e8] border border-[#8b6914]/35 rounded-lg pl-7 pr-3 py-1.5 text-[#2c1a0e] focus:outline-none focus:border-[#d4a84b]"
            />
          </div>
        </div>

        {/* Results list */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-3 flex flex-col gap-2">
          {sourceTab === 'module' ? (
            moduleMatches.length === 0 ? (
              <div className="p-8 text-center">
                <i className={`ph-bold ${meta.icon} text-2xl text-[#8b6914]/50 mb-1 block`}></i>
                <p className="text-xs text-[#6b4c2a]">
                  No hay recursos de tipo <strong>{meta.label}</strong> en el Módulo todavía.
                </p>
                <p className="text-[10.5px] text-[#8b6914] mt-1">
                  Puedes cambiar a la pestaña <strong>De Generales</strong> o pulsar <strong>Crear nuevo desde cero</strong>.
                </p>
              </div>
            ) : (
              moduleMatches.map(r => {
                const alreadyInSession = sessionLinkedIds.has(r.id);
                return (
                  <div
                    key={r.id}
                    className="bg-[#f0e6cc]/60 border border-[#8b6914]/30 rounded-lg p-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-cinzel font-bold text-xs text-[#2c1a0e] truncate">
                          {r.title || 'Sin título'}
                        </span>
                        {r.price && (
                          <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded bg-[#8b6914]/15 text-[#6b4c2a]">
                            {r.price}
                          </span>
                        )}
                        {r.cr && (
                          <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded bg-[#7a1c1c]/15 text-[#7a1c1c]">
                            VD {r.cr}
                          </span>
                        )}
                        {alreadyInSession && (
                          <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-[#1a5c2a]/15 text-[#1a5c2a]">
                            Ya en sesión
                          </span>
                        )}
                      </div>
                      {r.content && (
                        <p className="text-[10.5px] text-[#6b4c2a] line-clamp-1 mt-0.5">{r.content}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => onImportFromModule?.(r.id, false)}
                        className="text-[10.5px] font-bold px-2.5 py-1 rounded-lg bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] transition-colors"
                      >
                        {alreadyInSession ? 'Al bloque' : '+ Añadir'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onImportFromModule?.(r.id, true)}
                        className="text-[10.5px] font-bold px-2 py-1 rounded-lg bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#2c1a0e] border border-[#8b6914]/35 transition-colors"
                        title="Añadir y abrir editor para modificar"
                      >
                        <i className="ph-bold ph-pencil-simple"></i>
                      </button>
                    </div>
                  </div>
                );
              })
            )
          ) : loading ? (
            <div className="p-8 text-center text-xs text-[#6b4c2a]">
              <i className="ph-bold ph-spinner animate-spin text-lg block mb-1 text-[#8b6914]"></i>
              Cargando base de datos general...
            </div>
          ) : generalMatches.length === 0 ? (
            <div className="p-8 text-center">
              <i className="ph-bold ph-books text-2xl text-[#8b6914]/50 mb-1 block"></i>
              <p className="text-xs text-[#6b4c2a]">Sin resultados en Recursos Generales.</p>
            </div>
          ) : (
            <>
              {generalMatches.slice(0, limit).map(item => (
                <div
                  key={item.key}
                  className="bg-[#f0e6cc]/60 border border-[#8b6914]/30 rounded-lg p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-cinzel font-bold text-xs text-[#2c1a0e] truncate">
                        {item.title}
                      </span>
                      {item.badge && (
                        <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-[#8b6914]/15 text-[#6b4c2a]">
                          {item.badge}
                        </span>
                      )}
                    </div>
                    {item.subline && (
                      <div className="text-[10px] text-[#8b6914] font-semibold truncate">{item.subline}</div>
                    )}
                    {item.preview && (
                      <p className="text-[10px] text-[#6b4c2a] line-clamp-1 mt-0.5">{item.preview}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => onImportFromGeneral?.(item.payload, false)}
                      className="text-[10.5px] font-bold px-2.5 py-1 rounded-lg bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] transition-colors"
                      title="Importar copia al Módulo, a esta Sesión y al bloque activo"
                    >
                      + Importar
                    </button>
                    <button
                      type="button"
                      onClick={() => onImportFromGeneral?.(item.payload, true)}
                      className="text-[10.5px] font-bold px-2 py-1 rounded-lg bg-[#faf4e8] hover:bg-[#e8d4a8] text-[#2c1a0e] border border-[#8b6914]/35 transition-colors"
                      title="Importar y abrir editor para modificar"
                    >
                      <i className="ph-bold ph-pencil-simple"></i>
                    </button>
                  </div>
                </div>
              ))}

              {generalMatches.length > limit && (
                <button
                  type="button"
                  onClick={() => setLimit(prev => prev + PAGE_SIZE)}
                  className="w-full py-2 text-xs font-bold text-[#1a3a6b] bg-[#f0e6cc] hover:bg-[#e8d4a8] border border-[#8b6914]/30 rounded-lg"
                >
                  Cargar más ({generalMatches.length - limit} restantes)
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

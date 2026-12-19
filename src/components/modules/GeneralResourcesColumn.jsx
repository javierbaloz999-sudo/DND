import { useState, useEffect, useMemo } from 'react';
import { SHOP_ITEMS, SERVICES } from '../../data/shopItems.js';
import { formatCopperPrice, parseWeaponDataFromCatalog } from '../../utils/generalResourcesStore.js';

const ALL_SHOP_ITEM_CATS = [...new Set(SHOP_ITEMS.map(i => i.category))];
const ALL_SHOP_SERVICE_CATS = [...new Set(SERVICES.map(s => s.category))];

// Unified 5 core categories (1:1 symmetry with Module & Session) + 2 General-only compendiums (Bestiario & Conjuros)
const GENERAL_CATEGORIES = [
  { id: 'maps',         label: 'Mapas',        icon: 'ph-map-trifold'     },
  { id: 'items',        label: 'Objetos',      icon: 'ph-backpack'        },
  { id: 'hazards',      label: 'Peligros',     icon: 'ph-warning-octagon' },
  { id: 'descriptions', label: 'Lore / Pistas',icon: 'ph-scroll'          },
  { id: 'encounters',   label: 'Encuentros',   icon: 'ph-swords'          },
  { id: 'monsters',     label: 'Bestiario',    icon: 'ph-skull',      compendium: true },
  { id: 'spells',       label: 'Conjuros',     icon: 'ph-magic-wand', compendium: true },
];

const CREATE_OPTIONS = [
  { type: 'map',         label: 'Mapa',       icon: 'ph-map-trifold',     targetCategory: 'maps'         },
  { type: 'item',        label: 'Objeto',     icon: 'ph-backpack',        targetCategory: 'items'        },
  { type: 'hazard',      label: 'Peligro',    icon: 'ph-warning-octagon', targetCategory: 'hazards'      },
  { type: 'description', label: 'Lore/Pista', icon: 'ph-scroll',          targetCategory: 'descriptions' },
  { type: 'encounter',   label: 'Encuentro',  icon: 'ph-swords',          targetCategory: 'encounters'   },
];

const PAGE_SIZE = 40;

export default function GeneralResourcesColumn({
  moduleSourceIds,
  customCollection = [],
  localThumbs = {},
  onAddToModule,
  onInstantiateMonster = null,
  onCreateGeneralResource,
  onEditGeneralResource,
  onRemoveFromCollection,
  onOpenShop = null,
}) {
  const [category, setCategory] = useState('items');
  const [itemSubTab, setItemSubTab] = useState('gear'); // 'gear' | 'services' | 'magic' | 'custom'
  const [shopSubcat, setShopSubcat] = useState('');
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(PAGE_SIZE);

  // Lazy-loaded compendium data caches
  const [monstersData, setMonstersData] = useState(null);
  const [magicData, setMagicData] = useState(null);
  const [spellsData, setSpellsData] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLimit(PAGE_SIZE);
  }, [category, itemSubTab, shopSubcat, search]);

  useEffect(() => {
    let cancelled = false;
    if (category === 'monsters' && monstersData === null) {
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
        .catch(() => {
          if (!cancelled) setMonstersData([]);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    } else if (category === 'items' && itemSubTab === 'magic' && magicData === null) {
      setLoading(true);
      import('../../data/open5e_magicitems.json')
        .then(mod => {
          if (!cancelled) setMagicData(Array.isArray(mod.default) ? mod.default : []);
        })
        .catch(() => {
          if (!cancelled) setMagicData([]);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    } else if (category === 'spells' && spellsData === null) {
      setLoading(true);
      import('../../data/spells.json')
        .then(mod => {
          if (cancelled) return;
          const raw = mod.default || {};
          const arr = Object.entries(raw).map(([name, info]) => ({
            name,
            ...(info || {}),
          }));
          setSpellsData(arr);
        })
        .catch(() => {
          if (!cancelled) setSpellsData([]);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }
    return () => { cancelled = true; };
  }, [category, itemSubTab, monstersData, magicData, spellsData]);

  const mapCustomEntryToCard = (r) => {
    const thumbSrc = (r.localImageId && localThumbs[r.localImageId]) || r.imageUrl || '';
    const subline =
      r.type === 'hazard'
        ? [
            r.detectDc ? `Detectar CD ${r.detectDc}` : '',
            r.disarmDc ? `Desarme/Salv. CD ${r.disarmDc}` : '',
            r.damageOrEffect || '',
          ].filter(Boolean).join(' · ')
        : r.type === 'item'
        ? [r.isContainer ? 'Contenedor' : '', r.itemCategory, r.price, r.rarity].filter(Boolean).join(' · ')
        : r.type === 'encounter' && (r.enemies || []).length > 0
        ? (r.enemies || []).map(e => `${e.count || 1}x ${e.name || 'Enemigo'}`).join(', ')
        : r.tags || '';

    return {
      key: `col:${r.id}`,
      sourceId: `col:${r.id}`,
      collectionId: r.id,
      isCustom: true,
      thumbSrc,
      title: r.title || 'Sin título',
      badge: 'Propio',
      badgeCls: 'bg-[#1a5c2a]/15 text-[#1a5c2a] border-[#1a5c2a]/35',
      subline,
      preview: (r.content || '').slice(0, 120),
      toModuleResource: () => ({
        ...r,
        sourceCompendiumId: `col:${r.id}`,
      }),
    };
  };

  const items = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matchesSearch = (r) => {
      if (!q) return true;
      return (
        (r.title || '').toLowerCase().includes(q) ||
        (r.content || '').toLowerCase().includes(q) ||
        (r.tags || '').toLowerCase().includes(q) ||
        (r.itemCategory || '').toLowerCase().includes(q) ||
        (r.damageOrEffect || '').toLowerCase().includes(q)
      );
    };

    // Option A: Bestiario (MM 2024) instantiates directly into real Enemigos / Jefes in Entidades
    if (category === 'monsters') {
      return (monstersData || [])
        .filter(m => {
          if (!q) return true;
          return (
            (m.name || '').toLowerCase().includes(q) ||
            (m.monsterType || '').toLowerCase().includes(q) ||
            String(m.cr || '').toLowerCase().includes(q)
          );
        })
        .map((m, idx) => ({
          key: `monster:${m.name}:${idx}`,
          sourceId: `monster:${m.name}`,
          isMonster: true,
          rawMonster: m,
          title: m.name || 'Monstruo',
          badge: m.cr !== undefined ? `VD ${m.cr}` : 'Monstruo',
          badgeCls: 'bg-[#7a1c1c]/15 text-[#7a1c1c] border-[#7a1c1c]/35',
          subline: `CA ${m.ac || 10} · PV ${m.hp || 1}${m.monsterType ? ` · ${m.monsterType}` : ''}`,
          preview: (m.weapons || []).slice(0, 2).map(w => w.name).filter(Boolean).join(', '),
        }));
    }

    // Unified Objetos y Tesoros (Equipo / Servicios / Mágicos / Propios)
    if (category === 'items') {
      const customItems = (customCollection || [])
        .filter(r => {
          if (r.type !== 'item' || !matchesSearch(r)) return false;
          if (shopSubcat && (r.itemCategory || '') !== shopSubcat) return false;
          return true;
        })
        .map(mapCustomEntryToCard);

      if (itemSubTab === 'custom') return customItems;

      if (itemSubTab === 'magic') {
        const list = magicData || [];
        return list
          .filter(it => {
            if (!q) return true;
            return (
              (it.name || '').toLowerCase().includes(q) ||
              (it.type || '').toLowerCase().includes(q) ||
              (it.rarity || '').toLowerCase().includes(q)
            );
          })
          .map((it, idx) => ({
            key: `magic:${it.slug || it.name}:${idx}`,
            sourceId: `magic:${it.slug || it.name}`,
            title: it.name || 'Objeto mágico',
            badge: it.rarity || 'Mágico',
            badgeCls: 'bg-[#4a1c6b]/15 text-[#4a1c6b] border-[#4a1c6b]/35',
            subline: [it.type, it.requires_attunement ? 'Sintonización' : ''].filter(Boolean).join(' · '),
            preview: (it.desc || '').slice(0, 120),
            toModuleResource: () => ({
              type: 'item',
              subtype: 'magic',
              title: it.name || 'Objeto mágico',
              itemCategory: it.type || 'Objeto mágico',
              rarity: it.rarity || '',
              attunement: Boolean(it.requires_attunement),
              price: it.cost || '',
              content: it.desc || '',
              tags: [it.type, it.rarity].filter(Boolean).join(', '),
              sourceCompendiumId: `magic:${it.slug || it.name}`,
              ...parseWeaponDataFromCatalog(it),
            }),
          }));
      }

      const sourceList = itemSubTab === 'services' ? SERVICES : SHOP_ITEMS;
      const baseShop = sourceList
        .filter(it => {
          if (shopSubcat && it.category !== shopSubcat) return false;
          if (!q) return true;
          return (
            (it.name || '').toLowerCase().includes(q) ||
            (it.category || '').toLowerCase().includes(q) ||
            (it.desc || '').toLowerCase().includes(q)
          );
        })
        .map((it, idx) => {
          const priceStr = formatCopperPrice(it.basePrice);
          const prefix = itemSubTab === 'services' ? 'service' : 'shop';
          return {
            key: `${prefix}:${it.name}:${idx}`,
            sourceId: `${prefix}:${it.name}`,
            title: it.name,
            badge: priceStr || it.category,
            badgeCls: 'bg-[#8b6914]/15 text-[#6b4c2a] border-[#8b6914]/35',
            subline: it.category,
            preview: it.desc || '',
            toModuleResource: () => ({
              type: 'item',
              subtype: 'gear',
              title: it.name,
              itemCategory: it.category || (itemSubTab === 'services' ? 'Servicio' : 'Equipo'),
              price: priceStr,
              content: it.desc || '',
              tags: it.category || '',
              sourceCompendiumId: `${prefix}:${it.name}`,
              ...parseWeaponDataFromCatalog(it),
            }),
          };
        });

      return itemSubTab === 'gear' ? [...customItems, ...baseShop] : baseShop;
    }

    // Spells (PHB 2024): quick reference + 1-click Pergamino de Conjuro to Module
    if (category === 'spells') {
      const list = spellsData || [];
      return list
        .filter(sp => {
          if (!q) return true;
          return (
            (sp.name || '').toLowerCase().includes(q) ||
            (sp.nameAlt || '').toLowerCase().includes(q) ||
            (sp.school || '').toLowerCase().includes(q)
          );
        })
        .map((sp, idx) => {
          const lvl = sp.level === 0 ? 'Truco' : `Nv. ${sp.level ?? '?'}`;
          return {
            key: `spell:${sp.name}:${idx}`,
            sourceId: `spell:${sp.name}`,
            isSpell: true,
            title: sp.name,
            badge: lvl,
            badgeCls: 'bg-[#1a3a6b]/15 text-[#1a3a6b] border-[#1a3a6b]/35',
            subline: [sp.school, sp.castingTime, sp.range].filter(Boolean).join(' · '),
            preview: (sp.description || '').slice(0, 120),
            toModuleResource: () => ({
              type: 'item',
              subtype: 'consumable',
              title: `Pergamino de ${sp.name}`,
              itemCategory: `Pergamino (${lvl})`,
              content: [
                [sp.school, sp.castingTime, sp.range, sp.duration].filter(Boolean).join(' · '),
                sp.description || '',
              ].filter(Boolean).join('\n\n'),
              tags: [sp.school, lvl, 'Pergamino'].filter(Boolean).join(', '),
              sourceCompendiumId: `spell:${sp.name}`,
            }),
          };
        });
    }

    if (category === 'maps') {
      return (customCollection || [])
        .filter(r => r.type === 'map' && matchesSearch(r))
        .map(mapCustomEntryToCard);
    }

    if (category === 'hazards') {
      return (customCollection || [])
        .filter(r => r.type === 'hazard' && matchesSearch(r))
        .map(mapCustomEntryToCard);
    }

    if (category === 'descriptions') {
      return (customCollection || [])
        .filter(r => r.type === 'description' && matchesSearch(r))
        .map(mapCustomEntryToCard);
    }

    if (category === 'encounters') {
      return (customCollection || [])
        .filter(r => r.type === 'encounter' && matchesSearch(r))
        .map(mapCustomEntryToCard);
    }

    return [];
  }, [category, itemSubTab, shopSubcat, search, monstersData, magicData, spellsData, customCollection, localThumbs]);

  const visibleItems = items.slice(0, limit);

  const handleQuickCreate = (opt) => {
    setCategory(opt.targetCategory);
    if (opt.targetCategory === 'items') setItemSubTab('custom');
    onCreateGeneralResource?.(opt.type);
  };

  return (
    <div className="bg-[#f0e6cc] border border-[#8b6914]/35 rounded-xl shadow-sm flex flex-col h-[70vh] overflow-hidden">
      {/* Column header */}
      <div className="p-3 border-b border-[#8b6914]/25 flex flex-col gap-2 bg-[#e8d4a8]/45">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="w-5 h-5 rounded-md bg-[#3d2512] text-[#f2c96d] text-[10px] font-bold inline-flex items-center justify-center flex-shrink-0">
              1
            </span>
            <h4 className="font-cinzel font-bold text-xs text-[#2c1a0e] truncate">
              Recursos Generales
            </h4>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#8b6914]/15 text-[#6b4c2a]">
            {items.length}
          </span>
        </div>

        {/* Quick create buttons (exact 5 unified D&D 5.5 types) */}
        {onCreateGeneralResource && (
          <div className="flex flex-wrap gap-1">
            {CREATE_OPTIONS.map(opt => (
              <button
                key={opt.type}
                type="button"
                onClick={() => handleQuickCreate(opt)}
                className="text-[10px] font-bold bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] px-2 py-1 rounded-lg transition-colors flex items-center gap-1"
                title={`Crear nuevo ${opt.label} en Recursos Generales`}
              >
                <i className={`ph-bold ${opt.icon} text-[10px]`}></i>
                <span>+ {opt.label}</span>
              </button>
            ))}
          </div>
        )}

        {/* Category pills */}
        <div className="flex flex-wrap gap-1">
          {GENERAL_CATEGORIES.map(c => (
            <button
              key={c.id}
              type="button"
              onClick={() => setCategory(c.id)}
              className={`text-[9.5px] font-bold px-2 py-0.5 rounded-md transition-colors flex items-center gap-1 border ${
                category === c.id
                  ? 'bg-[#3d2512] text-[#f2e0b6] border-[#d4a84b]/60'
                  : c.compendium
                  ? 'bg-[#f0e6cc] text-[#5c3317] border-[#8b6914]/45 hover:bg-[#e8d4a8]'
                  : 'bg-[#faf4e8] text-[#6b4c2a] border-[#8b6914]/25 hover:bg-[#e8d4a8]'
              }`}
            >
              <i className={`ph-bold ${c.icon} text-[10px]`}></i>
              <span>{c.label}</span>
            </button>
          ))}
        </div>

        {/* Bestiario Option A hint */}
        {category === 'monsters' && (
          <div className="text-[10px] text-[#6b4c2a] bg-[#faf4e8]/80 border border-[#8b6914]/25 rounded-lg px-2 py-1 flex items-center gap-1.5">
            <i className="ph-bold ph-skull text-[#7a1c1c] flex-shrink-0"></i>
            <span>Crea directo un <strong>Enemigo</strong> o <strong>Jefe</strong> real (con PV, CA, ataques y peana) en Entidades.</span>
          </div>
        )}

        {/* Unified Objetos sub-tabs: Equipo / Servicios / Mágicos / Propios */}
        {category === 'items' && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#8b6914]/20">
            <div className="inline-flex rounded-lg border border-[#8b6914]/30 overflow-hidden bg-[#faf4e8]">
              {[
                { id: 'gear',     label: 'Equipo'    },
                { id: 'services', label: 'Servicios' },
                { id: 'magic',    label: 'Mágicos'   },
                { id: 'custom',   label: 'Propios'   },
              ].map(t => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => { setItemSubTab(t.id); setShopSubcat(''); }}
                  className={`text-[10px] font-bold px-2 py-1 transition-colors ${
                    itemSubTab === t.id
                      ? 'bg-[#8b6914] text-[#faf4e8]'
                      : 'text-[#6b4c2a] hover:bg-[#e8d4a8]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {(itemSubTab === 'gear' || itemSubTab === 'services') && (
              <select
                value={shopSubcat}
                onChange={e => setShopSubcat(e.target.value)}
                className="flex-1 min-w-[110px] text-[10.5px] font-semibold bg-[#faf4e8] border border-[#8b6914]/30 rounded-lg px-2 py-1 text-[#2c1a0e] focus:outline-none focus:border-[#d4a84b] cursor-pointer"
              >
                <option value="">Todas las categorías</option>
                {(itemSubTab === 'services' ? ALL_SHOP_SERVICE_CATS : ALL_SHOP_ITEM_CATS).map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            )}

            {onOpenShop && (
              <button
                type="button"
                onClick={onOpenShop}
                className="text-[10px] font-bold px-2 py-1 rounded-lg bg-[#3d2512] hover:bg-[#5c3317] text-[#f2c96d] border border-[#d4a84b]/40 transition-colors flex items-center gap-1"
                title="Abrir modo Mercader rápido"
              >
                <i className="ph-bold ph-coins text-xs"></i>
                <span>Mercader</span>
              </button>
            )}
          </div>
        )}

        {/* Search */}
        <div className="relative">
          <i className="ph-bold ph-magnifying-glass text-[#8b6914] text-xs absolute left-2.5 top-1/2 -translate-y-1/2"></i>
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Buscar en base de datos..."
            className="w-full text-xs bg-[#faf4e8] border border-[#8b6914]/30 rounded-lg pl-7 pr-7 py-1.5 text-[#2c1a0e] focus:outline-none focus:border-[#d4a84b]"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8b6914] hover:text-[#2c1a0e]"
            >
              <i className="ph-bold ph-x text-xs"></i>
            </button>
          )}
        </div>
      </div>

      {/* Scrollable catalog */}
      <div className="flex-1 overflow-y-auto custom-scrollbar p-2 flex flex-col gap-1.5">
        {loading ? (
          <div className="p-6 text-center text-xs text-[#6b4c2a]">
            <i className="ph-bold ph-spinner animate-spin text-lg block mb-1 text-[#8b6914]"></i>
            Cargando compendio...
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="p-6 text-center">
            <i className="ph-bold ph-books text-2xl text-[#8b6914]/50 mb-1 block"></i>
            <p className="text-xs text-[#6b4c2a]">
              {['maps', 'hazards', 'descriptions', 'encounters'].includes(category)
                ? 'Aún no tienes recursos propios en esta categoría.'
                : 'Sin resultados para esta búsqueda.'}
            </p>
            {['maps', 'hazards', 'descriptions', 'encounters'].includes(category) && (
              <p className="text-[10px] text-[#8b6914] mt-1">
                Crea uno con los botones de arriba o guarda una copia desde Recursos del Módulo.
              </p>
            )}
          </div>
        ) : (
          <>
            {visibleItems.map(item => {
              const inModule = !item.isMonster && moduleSourceIds.has(item.sourceId);
              return (
                <div
                  key={item.key}
                  className="bg-[#faf4e8] border border-[#8b6914]/25 hover:border-[#8b6914]/55 rounded-lg p-2 transition-colors flex items-start justify-between gap-2"
                >
                  <div
                    className={`flex items-start gap-2 flex-1 min-w-0 ${item.isCustom ? 'cursor-pointer' : ''}`}
                    onClick={() => {
                      if (item.isCustom && item.collectionId) {
                        onEditGeneralResource?.(item.collectionId);
                      }
                    }}
                  >
                    {item.thumbSrc && (
                      <img
                        src={item.thumbSrc}
                        alt={item.title}
                        className="w-10 h-10 rounded-md object-cover flex-shrink-0 border border-[#8b6914]/25"
                        loading="lazy"
                      />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`text-[8.5px] font-bold px-1.5 py-0.5 rounded border ${item.badgeCls}`}>
                          {item.badge}
                        </span>
                        {inModule && (
                          <span className="text-[8.5px] font-bold px-1.5 py-0.5 rounded bg-[#1a5c2a]/15 text-[#1a5c2a] border border-[#1a5c2a]/35">
                            En módulo
                          </span>
                        )}
                      </div>
                      <div className="font-cinzel font-bold text-xs text-[#2c1a0e] mt-1 truncate" title={item.title}>
                        {item.title}
                      </div>
                      {item.subline && (
                        <div className="text-[10px] text-[#8b6914] font-semibold truncate">
                          {item.subline}
                        </div>
                      )}
                      {item.preview && (
                        <p className="text-[10px] text-[#6b4c2a] line-clamp-1 mt-0.5">
                          {item.preview}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1 flex-shrink-0">
                    {item.isMonster ? (
                      <div className="flex flex-col gap-1">
                        <button
                          type="button"
                          onClick={() => onInstantiateMonster?.(item.rawMonster, 'enemy')}
                          className="text-[9.5px] font-bold px-2 py-1 rounded-lg bg-[#7a1c1c] hover:bg-[#5c1414] text-[#faf4e8] transition-colors flex items-center gap-1 shadow-sm"
                          title="Crear como Enemigo activo en Entidades (listo para Sesiones y VTT)"
                        >
                          <i className="ph-bold ph-skull text-[10px]"></i>
                          <span>+ Enemigo</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onInstantiateMonster?.(item.rawMonster, 'boss')}
                          className="text-[9.5px] font-bold px-2 py-1 rounded-lg bg-[#4a1c6b] hover:bg-[#361350] text-[#faf4e8] transition-colors flex items-center gap-1 shadow-sm"
                          title="Crear como Jefe (Boss) activo en Entidades"
                        >
                          <i className="ph-bold ph-crown-simple text-[10px]"></i>
                          <span>+ Jefe</span>
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onAddToModule(item.toModuleResource())}
                        className="text-[10px] font-bold px-2 py-1.5 rounded-lg bg-[#1a3a6b] hover:bg-[#0f2548] text-[#f2e0b6] transition-colors flex items-center gap-1 shadow-sm"
                        title={item.isSpell ? 'Añadir como Pergamino de Conjuro a Recursos del Módulo' : 'Añadir copia a Recursos del Módulo'}
                      >
                        <span>{item.isSpell ? 'Pergamino' : 'Módulo'}</span>
                        <i className="ph-bold ph-arrow-right text-[10px]"></i>
                      </button>
                    )}

                    {item.isCustom && item.collectionId && (
                      <div className="flex items-center gap-0.5">
                        {onEditGeneralResource && (
                          <button
                            type="button"
                            onClick={() => onEditGeneralResource(item.collectionId)}
                            className="text-[10px] text-[#6b4c2a] hover:text-[#1a3a6b] p-1"
                            title="Editar recurso general"
                          >
                            <i className="ph-bold ph-pencil-simple text-xs"></i>
                          </button>
                        )}
                        {onRemoveFromCollection && (
                          <button
                            type="button"
                            onClick={() => onRemoveFromCollection(item.collectionId)}
                            className="text-[10px] text-[#a08060] hover:text-[#7a1c1c] p-1"
                            title="Eliminar de Recursos Generales"
                          >
                            <i className="ph-bold ph-trash text-xs"></i>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {items.length > limit && (
              <button
                type="button"
                onClick={() => setLimit(prev => prev + PAGE_SIZE)}
                className="w-full py-2 text-xs font-bold text-[#1a3a6b] bg-[#faf4e8] hover:bg-[#e8d4a8] border border-[#8b6914]/30 rounded-lg transition-colors"
              >
                Cargar más ({items.length - limit} restantes)
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

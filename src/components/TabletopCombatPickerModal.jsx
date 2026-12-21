import { useState, useMemo, useEffect } from 'react';
import TokenAvatar from './TokenAvatar.jsx';
import { rollQuickInitiative } from '../hooks/useCombatLogic.js';
import { useFactions } from '../utils/factions.js';

function buildEntries(creatures) {
  const entries = [];
  const seenGroups = new Map();
  for (const c of creatures || []) {
    if (c.groupId) {
      const base = (c.name || '').replace(/\s+\d+$/, '').trim().toLowerCase();
      if (!seenGroups.has(c.groupId)) {
        const entry = {
          key: `group:${c.groupId}`,
          name: c.groupName || (c.name || '').replace(/\s+\d+$/, ''),
          count: 1,
          type: c.type,
          hasPlayer: c.type === 'player',
          _baseNames: new Set([base]),
          isMixed: c.type === 'player',
          factionId: c.factionId || null,
          token: c.token || '',
          tokenFrame: c.tokenFrame || 'auto',
          tokenMode: c.tokenMode || 'circle',
          stats: c.stats,
          initiative: c.initiative ?? 0,
          inCombat: Boolean(c.inCombat),
        };
        seenGroups.set(c.groupId, entry);
        entries.push(entry);
      } else {
        const g = seenGroups.get(c.groupId);
        g.count += 1;
        g.inCombat = g.inCombat || Boolean(c.inCombat);
        g._baseNames.add(base);
        if (c.type === 'player') {
          g.hasPlayer = true;
          g.type = 'player';
        }
        if (!g.factionId && c.factionId) g.factionId = c.factionId;
        g.isMixed = g.hasPlayer || g._baseNames.size > 1;
      }
    } else {
      entries.push({
        key: c.id,
        name: c.name,
        count: 1,
        type: c.type,
        hasPlayer: c.type === 'player',
        isMixed: false,
        factionId: c.factionId || null,
        token: c.token || '',
        tokenFrame: c.tokenFrame || 'auto',
        tokenMode: c.tokenMode || 'circle',
        stats: c.stats,
        initiative: c.initiative ?? 0,
        inCombat: Boolean(c.inCombat),
      });
    }
  }
  return entries;
}

const ROLE_LABELS = {
  player:  { label: 'PJ',      cls: 'bg-sky-900/20 text-sky-900 border-sky-700/40' },
  enemy:   { label: 'Enemigo', cls: 'bg-red-900/15 text-red-900 border-red-700/35' },
  boss:    { label: 'Jefe',    cls: 'bg-purple-900/15 text-purple-900 border-purple-700/35' },
  neutral: { label: 'PNJ',     cls: 'bg-emerald-900/15 text-emerald-900 border-emerald-700/35' },
};

export default function TabletopCombatPickerModal({
  creatures = [],
  viewMode = 'module',
  onConfirm,
  onClose,
}) {
  const { factions, getFactionById } = useFactions();
  const entries = useMemo(() => buildEntries(creatures), [creatures]);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all'); // 'all' | 'selected' | 'player' | 'enemy' | 'neutral'
  const [factionFilter, setFactionFilter] = useState('all'); // 'all' | factionId

  const [draft, setDraft] = useState(() => {
    const init = {};
    for (const entry of buildEntries(creatures)) {
      const hasInit = Number(entry.initiative) !== 0 && entry.initiative !== '';
      const defaultIncluded = viewMode === 'combat'
        ? entry.inCombat
        : (entry.type === 'player' || entry.hasPlayer);
      let initStr = hasInit ? String(entry.initiative) : '';
      if (defaultIncluded && !entry.hasPlayer && entry.type !== 'player' && !hasInit) {
        initStr = String(rollQuickInitiative(entry.stats));
      }
      init[entry.key] = {
        included: defaultIncluded,
        initiative: initStr,
        quantity: String(entry.count),
      };
    }
    return init;
  });

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const toggleIncluded = (entry) => {
    setDraft(prev => {
      const cur = prev[entry.key] || { included: false, initiative: '', quantity: String(entry.count) };
      const nextInc = !cur.included;
      let nextInit = cur.initiative;
      const numInit = parseInt(nextInit, 10);
      if (nextInc && !entry.hasPlayer && entry.type !== 'player' && (nextInit === '' || Number.isNaN(numInit) || numInit === 0)) {
        nextInit = String(rollQuickInitiative(entry.stats));
      }
      return { ...prev, [entry.key]: { ...cur, included: nextInc, initiative: nextInit } };
    });
  };

  const updateInit = (entry, val) => {
    setDraft(prev => {
      const cur = prev[entry.key] || { included: false, initiative: '', quantity: String(entry.count) };
      return {
        ...prev,
        [entry.key]: { ...cur, initiative: val, included: val !== '' ? true : cur.included },
      };
    });
  };

  const rollOne = (entry) => {
    const rolled = rollQuickInitiative(entry.stats);
    setDraft(prev => {
      const cur = prev[entry.key] || { included: true, initiative: '', quantity: String(entry.count) };
      return { ...prev, [entry.key]: { ...cur, included: true, initiative: String(rolled) } };
    });
  };

  const rerollSelectedEnemies = () => {
    setDraft(prev => {
      const next = { ...prev };
      for (const entry of entries) {
        if (entry.type === 'player' || entry.hasPlayer) continue;
        if (!next[entry.key]?.included) continue;
        next[entry.key] = { ...next[entry.key], initiative: String(rollQuickInitiative(entry.stats)) };
      }
      return next;
    });
  };

  const selectOnlyPlayers = () => {
    setDraft(prev => {
      const next = { ...prev };
      for (const entry of entries) {
        const isPj = entry.type === 'player' || entry.hasPlayer;
        next[entry.key] = { ...(next[entry.key] || { initiative: '', quantity: String(entry.count) }), included: isPj };
      }
      return next;
    });
  };

  const selectFactionMembers = (facId) => {
    setDraft(prev => {
      const next = { ...prev };
      for (const entry of entries) {
        if (entry.factionId !== facId) continue;
        const cur = next[entry.key] || { included: false, initiative: '', quantity: String(entry.count) };
        let nextInit = cur.initiative;
        const numInit = parseInt(nextInit, 10);
        if (!entry.hasPlayer && entry.type !== 'player' && (nextInit === '' || Number.isNaN(numInit) || numInit === 0)) {
          nextInit = String(rollQuickInitiative(entry.stats));
        }
        next[entry.key] = { ...cur, included: true, initiative: nextInit };
      }
      return next;
    });
  };

  const q = search.trim().toLowerCase();
  const filtered = useMemo(() => {
    return entries.filter(entry => {
      if (q && !(entry.name || '').toLowerCase().includes(q)) return false;
      if (roleFilter === 'selected' && !draft[entry.key]?.included) return false;
      if (roleFilter === 'player' && entry.type !== 'player') return false;
      if (roleFilter === 'enemy' && entry.type !== 'enemy' && entry.type !== 'boss') return false;
      if (roleFilter === 'neutral' && entry.type !== 'neutral') return false;
      if (factionFilter !== 'all' && entry.factionId !== factionFilter) return false;
      return true;
    }).sort((a, b) => {
      const aInc = draft[a.key]?.included ? 1 : 0;
      const bInc = draft[b.key]?.included ? 1 : 0;
      if (bInc !== aInc) return bInc - aInc;
      if (a.type === 'player' && b.type !== 'player') return -1;
      if (b.type === 'player' && a.type !== 'player') return 1;
      return (a.name || '').localeCompare(b.name || '');
    });
  }, [entries, q, roleFilter, factionFilter, draft]);

  const includedCount = entries.reduce((acc, entry) => {
    const cfg = draft[entry.key];
    if (!cfg?.included) return acc;
    return acc + entry.count;
  }, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Elegir participantes del combate"
    >
      <div className="bg-[#f0e6cc] border-2 border-[#8b6914] rounded-xl w-full max-w-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-4 py-3 bg-[#24160c] text-[#f2e0b6] border-b border-[#d4a84b]/40 flex items-center justify-between gap-2 flex-shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <i className="ph-bold ph-swords text-[#d4a84b] text-lg flex-shrink-0"></i>
            <div className="min-w-0">
              <h3 className="font-cinzel font-black text-sm tracking-wide truncate">
                {viewMode === 'module' ? 'Elegir Participantes e Iniciar Combate' : 'Participantes e Iniciativas'}
              </h3>
              <p className="text-[10.5px] text-[#c9a96e] truncate">
                Marca solo quienes pelearán en este encuentro ({includedCount} seleccionados)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#c9a96e] hover:text-white hover:bg-[#3d2512] transition-colors"
            title="Cerrar"
          >
            <i className="ph-bold ph-x text-base"></i>
          </button>
        </div>

        {/* Filters & Search */}
        <div className="px-4 py-2.5 bg-[#e8d4a8]/65 border-b border-[#8b6914]/30 flex flex-col gap-2 flex-shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative flex-1 min-w-[180px]">
              <i className="ph-bold ph-magnifying-glass text-[#8b6914] text-xs absolute left-2.5 top-1/2 -translate-y-1/2"></i>
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Buscar personaje o monstruo..."
                className="w-full bg-[#faf4e8] border border-[#8b6914]/45 rounded-lg pl-7 pr-2.5 py-1.5 text-xs text-[#2c1a0e] focus:outline-none focus:border-[#8b6914]"
                autoFocus
              />
            </div>

            {factions.length > 0 && (
              <select
                value={factionFilter}
                onChange={e => setFactionFilter(e.target.value)}
                className="text-xs font-bold bg-[#faf4e8] border border-[#8b6914]/45 rounded-lg px-2.5 py-1.5 text-[#2c1a0e]"
              >
                <option value="all">Todas las facciones</option>
                {factions.map(f => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            )}

            {factionFilter !== 'all' && (
              <button
                type="button"
                onClick={() => selectFactionMembers(factionFilter)}
                className="px-2.5 py-1.5 rounded-lg bg-[#3d2512] hover:bg-[#5c3317] text-[#f2d08b] text-[11px] font-bold transition-colors"
                title="Marcar a todos los miembros de esta facción para que entren al combate"
              >
                + Sumar facción
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1 flex-wrap">
              {[
                { id: 'all',      label: 'Todos' },
                { id: 'selected', label: `Elegidos (${includedCount})` },
                { id: 'player',   label: 'PJs' },
                { id: 'enemy',    label: 'Enemigos / Jefes' },
                { id: 'neutral',  label: 'PNJs' },
              ].map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRoleFilter(tab.id)}
                  className={`px-2 py-0.5 rounded-md text-[10.5px] font-bold border transition-colors ${
                    roleFilter === tab.id
                      ? 'bg-[#3d2512] text-[#f2e0b6] border-[#3d2512]'
                      : 'bg-[#faf4e8] text-[#5c3317] border-[#8b6914]/35 hover:bg-[#f0e6cc]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={selectOnlyPlayers}
                className="px-2 py-0.5 rounded text-[10.5px] font-bold text-[#5c3317] hover:bg-[#e0ccaa] transition-colors"
                title="Dejar marcados solo los PJs"
              >
                Solo PJs
              </button>
              <button
                type="button"
                onClick={rerollSelectedEnemies}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#8b6914]/20 hover:bg-[#8b6914]/35 text-[#5c3317] text-[10.5px] font-bold transition-colors"
                title="Relanzar 1d20 + DES para enemigos/PNJs marcados"
              >
                <i className="ph-bold ph-dice-five text-xs"></i>
                Tirar enemigos
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable participant list */}
        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-3 space-y-1.5">
          {filtered.length === 0 ? (
            <p className="text-xs text-[#6b4c2a] text-center py-8 italic">
              No hay personajes que coincidan con el filtro.
            </p>
          ) : (
            filtered.map(entry => {
              const cfg = draft[entry.key] || { included: false, initiative: '', quantity: String(entry.count) };
              const roleMeta = ROLE_LABELS[entry.type] || ROLE_LABELS.enemy;
              const fac = entry.factionId ? getFactionById(entry.factionId) : null;

              return (
                <div
                  key={entry.key}
                  onClick={() => toggleIncluded(entry)}
                  className={`flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg border cursor-pointer transition-colors ${
                    cfg.included
                      ? 'bg-[#faf4e8] border-[#8b6914] shadow-sm'
                      : 'bg-[#f5ead4]/60 border-[#8b6914]/25 opacity-75 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={Boolean(cfg.included)}
                      onChange={() => toggleIncluded(entry)}
                      onClick={e => e.stopPropagation()}
                      className="w-4 h-4 accent-[#7a1c1c] cursor-pointer flex-shrink-0"
                    />
                    <TokenAvatar
                      token={entry.token}
                      tokenFrame={entry.tokenFrame}
                      tokenMode={entry.tokenMode}
                      creatureType={entry.type}
                      name={entry.name}
                      size="xs"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-cinzel font-bold text-xs text-[#2c1a0e] truncate">
                          {entry.name}{entry.count > 1 ? ` (×${entry.count})` : ''}
                        </span>
                        <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded border ${roleMeta.cls}`}>
                          {roleMeta.label}
                        </span>
                        {fac && (
                          <span
                            className="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.2 rounded-full"
                            style={{ backgroundColor: `${fac.color}22`, color: '#2c1a0e', border: `1px solid ${fac.color}70` }}
                          >
                            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: fac.color }} />
                            {fac.name}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 flex-shrink-0" onClick={e => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => rollOne(entry)}
                      title="Tirar 1d20 + DES"
                      className="p-1.5 rounded-md bg-[#e8d4a8] hover:bg-[#d4b886] text-[#5c3317] transition-colors"
                    >
                      <i className="ph-bold ph-dice-five text-xs"></i>
                    </button>
                    <input
                      type="number"
                      value={cfg.initiative}
                      onChange={e => updateInit(entry, e.target.value)}
                      placeholder="Init"
                      className="w-14 text-center bg-white border border-[#8b6914]/45 text-[#2c1a0e] font-mono font-bold rounded-md px-1.5 py-1 text-xs focus:outline-none focus:border-[#8b6914]"
                    />
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 bg-[#e8d4a8]/75 border-t border-[#8b6914]/35 flex items-center justify-between gap-3 flex-shrink-0">
          <div className="text-[11px] text-[#5c3317]">
            <strong className="text-[#2c1a0e]">{includedCount}</strong> {includedCount === 1 ? 'combatiente elegido' : 'combatientes elegidos'}
            <span className="block text-[10px] text-[#6b4c2a]">
              Los enemigos/PNJs marcados tiran 1d20 + DES automáticamente
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg text-xs font-bold text-[#5c3317] hover:bg-[#e0ccaa] transition-colors"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={includedCount === 0}
              onClick={() => {
                onConfirm?.(draft);
                onClose?.();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#7a1c1c] hover:bg-[#5c1010] disabled:opacity-40 text-[#f2e0b6] text-xs font-bold shadow transition-colors"
            >
              <i className="ph-bold ph-sword text-sm"></i>
              {viewMode === 'module' ? 'Iniciar Combate' : 'Aplicar participantes'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

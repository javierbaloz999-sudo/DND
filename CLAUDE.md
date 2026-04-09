# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

A D&D 5e combat initiative tracker built in Spanish as a Vite + React + Tailwind CSS single-page app. No backend.

## Commands

```bash
npm run dev      # Start dev server with HMR (http://localhost:5173)
npm run build    # Production build → dist/
npm run preview  # Preview the production build locally
```

## Architecture

```
src/
  main.jsx                    # ReactDOM.createRoot entry point
  App.jsx                     # UI shell: sidebar state + wires hook → components
  hooks/
    useCombatLogic.js         # All state, combat logic, localStorage persistence, keyboard shortcuts
  components/
    Header.jsx                # Sticky top bar: title, round counter, turn controls
    Sidebar.jsx               # Collapsible left panel: add-creature form + utility buttons
    CombatList.jsx            # Scrollable creature list + column headers + empty state
    CreatureCard.jsx          # One creature row: initiative, name, HP, actions, expand toggle
    ExpandableDetails.jsx     # Expanded panel: ability scores, weapons, R/I/V, notes
    ConcentrationModal.jsx    # Overlay modal for concentration save checks
  constants/
    index.js                  # CONDITIONS, CONDITION_ICONS, DAMAGE_TYPES, TYPE_STYLES
  utils/
    index.jsx                 # generateId(), getTypeIcon()
  styles/
    index.css                 # Tailwind directives + all custom CSS (animations, gradients, design tokens)
```

### Data flow

`useCombatLogic` owns all state and exposes handlers. `App` passes them down as props — there is no context or global store.

```
useCombatLogic (all data + logic)
  └─► App (sidebarOpen state only)
        ├─► Header       (round, turn controls)
        ├─► Sidebar      (add creature form — owns its own form state)
        └─► CombatList
              └─► CreatureCard (per-creature hpInput and pendingDelete state)
                    └─► ExpandableDetails
```

### Key state in `useCombatLogic`

| State | Persisted | Purpose |
|---|---|---|
| `creatures[]` | `dndTracker_React` | All combatants |
| `round` | `dndTracker_Round` | Current round number |
| `turnIndex` | `dndTracker_Turn` | Active creature index (-1 = pre-combat) |
| `hpFlash` | — | Transient flash animation state keyed by creature id |
| `concCheck` | — | Non-null triggers the concentration modal |

### Creature object shape

```js
{
  id, name,
  type,           // 'player' | 'enemy' | 'neutral' | 'boss'
  initiative, maxHp, currentHp, tempHp, ac,
  conditions[],   // names from CONDITIONS array
  resistances[], immunities[], vulnerabilities[],  // names from DAMAGE_TYPES
  legRes[], legAct[],  // boolean[] for boss legendary resources
  deathSaves: { successes, failures },
  stats: { str, dex, con, int, wis, cha },
  weapons: [{ name, hit, dmg }],
  actionDescription,
  showDetails,
}
```

### CSS design system (`src/styles/index.css`)

Custom classes used throughout JSX — not standard Tailwind utilities:

- `.card-{type}` / `.card-active-{type}` — gradient backgrounds per creature type (player/enemy/neutral/boss)
- `.hp-bar-fill` + `.hp-high/mid/low/crit` + `.hp-bar-active` — HP bar gradient fills + glow
- `.turn-glow` — pulsing box-shadow animation; reads `--glow-color` CSS var set inline on the active card
- `.flash-damage` / `.flash-heal` — 0.65s background flash on HP change
- `.header-gradient`, `.sidebar-panel`, `.sidebar-panel-header`, `.combat-list-section` — panel backgrounds
- `.title-cinzel`, `.round-counter`, `.round-label`, `.font-cinzel`, `.section-label`, `.col-header-label` — Cinzel serif typography
- `.btn-next-turn` — styled next-turn button with hover lift effect
- `.conc-modal` — amber-dark concentration check modal background
- `.empty-sword-icon`, `.empty-step-number` — empty state decorations

### `TYPE_STYLES` (`src/constants/index.js`)

Maps creature type → Tailwind classes used for borders, text, focus rings, and the CSS `--glow-color` value. Referenced in `CreatureCard` and `Sidebar`.

## localStorage keys

`dndTracker_React`, `dndTracker_Round`, `dndTracker_Turn` — clear via DevTools to reset persisted state.

# Codebase Quick Reference

Use this to tell me exactly where to work without explanation.

---

## Views (top-level routing)

| What | File | Notes |
|---|---|---|
| **DM App shell** | `src/App.jsx` | Switches between combat / npcs / session views; wires sync |
| **Player view** (URL `?session=X&char=Y`) | `src/components/PlayerView.jsx` | Full player-facing page |

---

## DM Views (tab switching in Header)

| Tab | Component | Purpose |
|---|---|---|
| **Combat** | `src/components/CombatList.jsx` | The main combat tracker list |
| **NPCs** | `src/components/NPCTracker.jsx` | NPC roster with attitude, notes, voice ref |
| **Sesión** | `src/components/SessionTracker.jsx` | Session log (date, summary, key events) |

---

## Combat View — DM

| Area | File | Notes |
|---|---|---|
| Top bar (round counter, turn buttons) | `src/components/Header.jsx` | Also has tab nav |
| Left panel (add creature, sort, session) | `src/components/Sidebar.jsx` | Collapsible; contains `AddCreatureModal`, `ShopModal`, `SessionSharePanel` |
| Creature row | `src/components/CreatureCard.jsx` | Initiative, name, HP bar, conditions, action buttons |
| Expanded creature details | `src/components/ExpandableDetails.jsx` | Tabbed: **Combate** (weapons, AC), **Magia** (spells), **Clase** (class features/resources), **Perfil** (stats, skills, notes, items) |
| Concentration check overlay | `src/components/ConcentrationModal.jsx` | Amber modal triggered on damage |

---

## Player View

| Area | File | Notes |
|---|---|---|
| Player top bar | `src/components/PlayerHeader.jsx` | Character name + round info |
| Character sheet (left) | `src/components/PlayerCharacterPanel.jsx` | HP, conditions, stats, skills — mirrors `ExpandableDetails` tabs |
| Combat sidebar (right) | `src/components/PlayerCombatPanel.jsx` | Party HP bars, enemy list, current turn |

---

## Modals

| Modal | File | Trigger |
|---|---|---|
| Add creature | `src/components/AddCreatureModal.jsx` | "+" button in Sidebar |
| Monster picker (Open5e) | `src/components/MonsterPickerModal.jsx` | Inside AddCreatureModal |
| Weapon picker | `src/components/WeaponPickerModal.jsx` | Inside ExpandableDetails > Combate |
| Item picker (Open5e) | `src/components/Open5eItemPickerModal.jsx` | Inside ExpandableDetails > Perfil |
| Spell picker | `src/components/SpellPickerModal.jsx` | Inside ExpandableDetails > Magia |
| Shop | `src/components/ShopModal.jsx` | Button in Sidebar |
| Start session | `src/components/StartSessionModal.jsx` | Inside SessionSharePanel |

---

## Data & Logic

| What | File |
|---|---|
| All combat state & handlers | `src/hooks/useCombatLogic.js` |
| Firebase session sync (DM side) | `src/hooks/useSyncSession.js` |
| Firebase session listener (player side) | `src/hooks/usePlayerSession.js` |
| Firebase config | `src/firebase/config.js` |
| Firestore read/write helpers | `src/firebase/sessionService.js` |
| Class features data | `src/data/classFeatures.js` |
| Subclass features data | `src/data/subclassFeatures.js` |
| Subclass spells data | `src/data/subclassSpells.js` |
| Shop items data | `src/data/shopItems.js` |
| Constants (CONDITIONS, DAMAGE_TYPES, TYPE_STYLES…) | `src/constants/index.js` |
| Icons (class icons, dice icons) | `src/icons/index.js` |

---

## Spell UI

| What | File |
|---|---|
| Inline spell list + slot tracker | `src/components/SpellPanelInline.jsx` |
| Individual spell card (expand/collapse) | `src/components/SpellCard.jsx` |

---

## CSS & Styles

All custom CSS lives in `src/styles/index.css`.  
Key classes: `.card-{type}`, `.card-active-{type}`, `.hp-bar-fill`, `.hp-high/mid/low/crit`, `.turn-glow`, `.flash-damage`, `.flash-heal`.

---

## localStorage keys

| Key | What it stores |
|---|---|
| `dndTracker_React` | All creatures |
| `dndTracker_Round` | Current round |
| `dndTracker_Turn` | Current turn index |
| `dndTracker_Sessions` | Session log entries |

---
description: Reglas de trabajo, arquitectura, sincronización Firebase, estilos y referencia rápida del proyecto D&D 5e DM Tracker.
---

# AGENTS.md — D&D 5e DM Tracker

Guía y reglas permanentes del proyecto para agentes y colaboradores.

---

## Reglas de Trabajo (Obligatorias)

1. **Idioma:** Responder siempre al usuario en **español** y mantener toda la interfaz de usuario (títulos, botones, etiquetas, placeholders, tooltips y mensajes) en **español**.
2. **Git y ramas:** Trabajar siempre en **ramas** (por ejemplo `diciembre2026` o `feature/...`). **Nunca hacer `git push` directo a `main`** sin confirmación explícita del usuario. No subir archivos generados ni dependencias (`node_modules/`, `dist/`, `public/assets/dice-box/`).
3. **Verificación obligatoria:** Ejecutar siempre `npm run build` y confirmar que compila sin errores antes de dar por terminada cualquier tarea de código.
4. **Cuidado con Firebase:** **Consultar siempre al usuario** antes de modificar `src/firebase/config.js`, las reglas de seguridad o el esquema/estructura de datos en Firestore (`sessions/{sessionId}`, `PLAYER_EDITABLE_FIELDS`, etc.).

---

## Resumen del Proyecto

Aplicación web para Dungeon Masters de **D&D 5e** en español, construida con **Vite + React 18 + Tailwind CSS**, con:
- **Vista de DM:** Tracker de iniciativa/combate, gestión de NPCs, bitácora de sesiones, tienda interactiva con precios ajustables por actitud, hechizos/subclases/monstruos/objetos (Open5e) y bandeja de **dados 3D** (`@3d-dice/dice-box`) con registro de tiradas.
- **Vista de Jugador en tiempo real:** Sincronizada mediante **Firebase Firestore** a través de enlaces compartibles por personaje (`?session=X&char=Y` y modo compacto `&mode=popup`).

---

## Comandos

```bash
npm install      # Instala dependencias y corre postinstall (copia assets de DiceBox a public/assets/dice-box/)
npm run dev      # Servidor de desarrollo con HMR (http://localhost:5173)
npm run build    # Build de producción → dist/
npm run preview  # Previsualiza el build de producción localmente
```

> **Nota sobre dados 3D:** `DiceTray.jsx` carga sus recursos desde `/assets/dice-box/`. El script `scripts/setup-dice-assets.mjs` se ejecuta automáticamente en `postinstall` para copiarlos desde `node_modules/@3d-dice/dice-box/dist/`.

---

## Vistas y Enrutamiento (Top-Level)

| Vista | Archivo | Cómo se activa |
|---|---|---|
| **App del DM** | `src/App.jsx` (`DMApp`) | URL base sin parámetros de sesión |
| **Vista de Jugador** | `src/components/PlayerView.jsx` | `?session=<ID>&char=<TOKEN>` |
| **Vista de Jugador (Popup)** | `src/components/PlayerViewPopup.jsx` | `?session=<ID>&char=<TOKEN>&mode=popup` |

### Pestañas de la Vista DM (Header)

| Pestaña | Componente | Propósito |
|---|---|---|
| **Combate** | `src/components/CombatList.jsx` | Lista principal del tracker de iniciativa y combate |
| **NPCs** | `src/components/NPCTracker.jsx` | Roster de NPCs con actitud, notas, referencia de voz y generador de nombres |
| **Sesión** | `src/components/SessionTracker.jsx` | Bitácora de sesiones (fecha, resumen, eventos clave) |

---

## Mapa de Arquitectura (`src/`)

### Combate — DM
- `src/components/Header.jsx` — Barra superior fija: título, contador de ronda, controles de turno y navegación de pestañas.
- `src/components/Sidebar.jsx` — Panel izquierdo colapsable: botones de orden/utilidades, tienda y `SessionSharePanel`.
- `src/components/CreatureCard.jsx` — Fila de criatura: iniciativa, nombre, barra de HP, condiciones, acciones rápidas y botón de expandir.
- `src/components/ExpandableDetails.jsx` — Panel desplegable con pestañas: **Combate** (armas, CA, acciones), **Magia** (hechizos y espacios), **Clase** (rasgos y recursos de clase/subclase), **Perfil** (atributos, habilidades, notas, monedas e ítems).
- `src/components/ConcentrationModal.jsx` — Modal ámbar de salvación de concentración al recibir daño.

### Vista de Jugador
- `src/components/PlayerHeader.jsx` — Barra superior con nombre del personaje e info de ronda/turno.
- `src/components/PlayerCharacterPanel.jsx` — Hoja de personaje (HP, condiciones, atributos, habilidades, hechizos, equipo).
- `src/components/PlayerCombatPanel.jsx` — Barra lateral de combate (HP del grupo, enemigos visibles, turno actual).
- `src/components/SessionSharePanel.jsx` — Panel del DM para iniciar/detener sesión online, copiar links y gestionar permisos `canEdit`.

### Modales y Selectores
- `src/components/AddCreatureModal.jsx` — Alta de criatura (desde Sidebar).
- `src/components/MonsterPickerModal.jsx` — Buscador de monstruos (dentro de `AddCreatureModal`).
- `src/components/WeaponPickerModal.jsx` — Selector de armas (dentro de `ExpandableDetails > Combate`).
- `src/components/Open5eItemPickerModal.jsx` — Selector de objetos mágicos/equipo Open5e (dentro de `ExpandableDetails > Perfil`).
- `src/components/SpellPickerModal.jsx` — Selector de hechizos (dentro de `ExpandableDetails > Magia`).
- `src/components/ShopModal.jsx` — Tienda con multiplicadores por actitud, precios personalizados y envío directo de ítems a jugadores.
- `src/components/StartSessionModal.jsx` — Configuración para iniciar sesión sincronizada en Firebase.

### Hechizos y Dados
- `src/components/SpellPanelInline.jsx` — Lista inline de hechizos y control de espacios de conjuro.
- `src/components/SpellCard.jsx` — Tarjeta expandible de un hechizo individual.
- `src/components/DiceTray.jsx` — Bandeja de dados 3D con `@3d-dice/dice-box`, colores, modificadores y desglose de daño. Emite el evento global `dnd-roll-result`.
- `src/components/RollLog.jsx` — Historial de tiradas (local o sincronizado con jugadores vía Firebase).
- `src/utils/dice.js` — Utilidades de parseo y tirada de dados.

### Hooks, Firebase y Datos
- `src/hooks/useCombatLogic.js` — Estado central de combate (`creatures`, `round`, `turnIndex`, `viewMode`, `hpFlash`, `concCheck`), persistencia en `localStorage` y atajos de teclado.
- `src/hooks/useSyncSession.js` — Sincronización DM ↔ Firestore (debounced para combate/criaturas + actualizaciones inmediatas + log de tiradas).
- `src/hooks/usePlayerSession.js` — Suscripción y edición en tiempo real del lado del jugador.
- `src/firebase/config.js` — Inicialización de Firebase / Firestore (`db`).
- `src/firebase/sessionService.js` — Helpers de lectura/escritura en Firestore y lista `PLAYER_EDITABLE_FIELDS`.
- `src/constants/index.js` — `CONDITIONS`, `CONDITION_ICONS`, `DAMAGE_TYPES`, `DAMAGE_TYPE_STYLES`, `TYPE_STYLES`.
- `src/data/` — `classFeatures.js`, `subclassFeatures.js`, `subclassSpells.js`, `shopItems.js`, `npcNames.js`, `monsters.json`, `spells.json`, `weapons.json`, `open5e_weapons.json`, `open5e_magicitems.json`.
- `src/icons/index.js` — Iconos SVG de clases, razas, tipos de monstruo, combate y dados.
- `src/utils/index.jsx` — `generateId()`, `getTypeIcon()` y utilidades generales.

---

## Flujo de Datos y Sincronización Firebase

- No existe Context ni store global: `useCombatLogic` concentra el estado de combate y `App.jsx` pasa datos y handlers por props.
- **Regla crítica de sincronización (`PLAYER_EDITABLE_FIELDS`):** Cuando una sesión de Firebase está activa y un personaje jugador tiene `canEdit: true`, el sync masivo con debounce del DM **omite** los campos listados en `PLAYER_EDITABLE_FIELDS` (`currentHp`, `tempHp`, `conditions`, `deathSaves`, `items`, `gold/silver/electrum/copper`, `spells`, `weapons`, `notes`, `stats`, etc.) para no pisar cambios del jugador.
- Por eso, cuando el **DM** modifica alguno de esos campos en un jugador editable (daño/curación, condiciones, monedas o entregar un ítem de la tienda), `App.jsx` debe empujarlo explícitamente con `sync.immediateHpSync(creatureId, fields)` para que llegue a Firestore y al jugador.

### Forma base del objeto Criatura (`creatures[]`)

```js
{
  id, name,
  type,                 // 'player' | 'enemy' | 'neutral' | 'boss'
  initiative, maxHp, currentHp, tempHp, ac,
  conditions: [],       // nombres de CONDITIONS
  resistances: [], immunities: [], vulnerabilities: [], // nombres de DAMAGE_TYPES
  legRes: [], legAct: [], // boolean[] para recursos legendarios
  deathSaves: { successes, failures },
  stats: { str, dex, con, int, wis, cha },
  weapons: [{ name, hit, dmg }],
  spells: [], items: [], classResources: [],
  gold, silver, electrum, copper,
  actionDescription, notes, showDetails,
}
```

---

## Sistema de Diseño y CSS (`src/styles/index.css`)

Todo el CSS personalizado vive en `src/styles/index.css` (además de las directivas de Tailwind). Mantener coherencia con los tokens y clases existentes:
- `.card-{type}` / `.card-active-{type}` — Fondos degradados por tipo de criatura (`player`, `enemy`, `neutral`, `boss`).
- `.hp-bar-fill` + `.hp-high` / `.hp-mid` / `.hp-low` / `.hp-crit` + `.hp-bar-active` — Barras de vida y brillo activo.
- `.turn-glow` — Animación de pulso en turno activo (usa la variable CSS `--glow-color` definida por `TYPE_STYLES`).
- `.flash-damage` / `.flash-heal` — Destello visual al cambiar HP.
- `.header-gradient`, `.sidebar-panel`, `.sidebar-panel-header`, `.combat-list-section` — Superficies principales.
- `.title-cinzel`, `.round-counter`, `.round-label`, `.font-cinzel`, `.section-label`, `.col-header-label` — Tipografía serif Cinzel.
- `.btn-next-turn`, `.conc-modal`, `.empty-sword-icon`, `.empty-step-number`.

`TYPE_STYLES` (`src/constants/index.js`) mapea cada tipo de criatura a clases Tailwind de borde/texto/focus y al valor `--glow-color`.

---

## Claves de `localStorage`

| Clave | Contenido |
|---|---|
| `dndTracker_React` | Lista de criaturas del combate |
| `dndTracker_Round` | Ronda actual |
| `dndTracker_Turn` | Índice del turno activo (`-1` = pre-combate) |
| `dndTracker_ViewMode` | Modo de visualización del tracker |
| `dndTracker_NPCs` | Roster de NPCs |
| `dndTracker_Sessions` | Entradas de la bitácora de sesiones |
| `dndTracker_ShopPrices` | Sobrescrituras personalizadas de precios en la tienda |
| `dndTracker_DmId` | ID persistente del DM para sesiones Firebase |
| `dndTracker_ActiveSession` | ID de la sesión de Firebase activa actualmente |

---
title: Guía del Vault de Obsidian para Tablero de DM
tags:
  - dnd
  - guia
---

# Guía: Diseñar tu Módulo de D&D en Obsidian

Esta carpeta es una plantilla lista para abrir como **Bóveda (Vault)** en Obsidian. Todo lo que escribas siguiendo estas plantillas se puede importar en 1 clic dentro del **Tablero de DM** (`Ajustes > Importar / Exportar > Obsidian`).

## Estructura recomendada de carpetas

```text
Mi_Modulo_DnD/
├── Modulo.md              (datos generales del módulo)
├── Mapas/                 (imágenes .jpg/.png/.webp + notas tipo: mapa)
├── Personajes/            (notas tipo: personaje para PNJ, Enemigos y Jefes)
├── Objetos/               (notas tipo: objeto, incluyendo Contenedores)
├── Pistas/                (notas tipo: pista para lore, cartas y rumores)
├── Peligros/              (notas tipo: peligro para trampas y acertijos)
├── Sesiones/              (notas tipo: bloque organizadas por sesión)
└── Plantillas/            (referencia; el importador ignora esta carpeta)
```

## Cómo conectar notas (Wikilinks)
Usa enlaces normales de Obsidian `[[Nombre de la Nota]]` dentro de las propiedades de cada `Bloque de Escena` (`mapas`, `personajes`, `pistas`, `objetos`, `peligros`, `salidas` y `contenedores`). Al importar la carpeta, la app resuelve automáticamente cada enlace y arma las sesiones, contenedores, pruebas y recursos listos para el VTT.

## Prompt listo para pegar en otra IA
Puedes copiar este bloque en cualquier IA para que genere archivos `.md` 100% compatibles con tu bóveda y tu aplicación:

> [!tip] Prompt para generar notas de Obsidian compatibles
> Genera archivos Markdown para mi bóveda de Obsidian siguiendo exactamente las plantillas de `Plantillas/`:
> - Cada nota lleva frontmatter YAML con `tipo:` (`modulo`, `mapa`, `objeto`, `pista`, `peligro`, `personaje`, `bloque`).
> - Usa wikilinks `[[Nombre]]` para conectar mapas, personajes, pistas, objetos, peligros y salidas en cada bloque.
> - En `Plantilla_Objeto.md`, si es un cofre, ropero, monedero o bolsa, marca `contenedor: true` y define `espacios_max` y `peso_max`.
> - En `Plantilla_Personaje.md`, si vende artículos, marca `mercader: true`, agrega `regateo_niveles` (ej. `12:5, 14:10, 20:20`) y lista los productos en `tienda:`.
> - En `Plantilla_Bloque_Escena.md`, escribe el texto para leer en voz alta en un callout `> [!quote] Leer en voz alta`, agrupa botín en `contenedores:`, y redacta las pruebas en `## Pruebas y CDs` con formato:
>   `- Percepción CD 14 | Nota breve | exito: pista:[[Nombre Pista]] (privado), texto:Mensaje (privado) | fallo: dano:2d6 Perforante, condicion:Envenenado`

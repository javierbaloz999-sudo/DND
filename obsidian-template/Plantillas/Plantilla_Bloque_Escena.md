---
tipo: bloque
sesion: 1
sesion_titulo: "Sesión 1: Sombras en la Taberna"
orden: 1
titulo: La Taberna del Pony Feliz
duracion: 45
ambiente: tavern
mapas:
  - "[[La Taberna del Pony Feliz]]"
personajes:
  - "[[Helga la Tabernera]]"
pistas:
  - "[[Nota clavada en la puerta]]"
objetos:
  - "[[Cofre de roble reforzado]]"
peligros:
  - "[[Dardo envenenado en la cerradura]]"
contenedores:
  - nombre: Cofre bajo la barra
    objeto_contenedor: "[[Cofre de roble reforzado]]"
    espacios_max: 10
    peso_max: 300
    objetos:
      - "[[Llave antigua]]"
      - "[[Poción de curación]]"
salidas:
  - "[[El Sótano de la Bodega]]"
---

# La Taberna del Pony Feliz

> [!quote] Leer en voz alta
> Al abrir la pesada puerta de roble, el aroma a pan recién horneado y cerveza especiada envuelve al grupo. Un fuego crepita en la chimenea mientras un par de parroquianos conversan en voz baja junto a la barra.

## Pruebas y CDs
- Percepción CD 14 | Notar rasguños recientes junto a la trampilla de la bodega | exito: pista:[[Nota clavada en la puerta]] (privado), texto:Ves marcas frescas de garras cerca de las bisagras. (privado) | fallo: texto:El ruido de la taberna te distrae y no notas nada inusual. (privado)
- Salvación de Constitución CD 13 | Concurso de bebida con el enano de la barra | exito: texto:Aguantas el trago con firmeza y te ganas el respeto del salón. (publico) | fallo: condicion:Envenenado, texto:El licor te golpea fuerte y empiezas a marearte. (publico)
- Salvación de Destreza CD 14 | Esquivar el dardo de la cerradura | exito: dano:2d6 Veneno (mitad) | fallo: dano:2d6 Veneno, condicion:Envenenado

## Notas DM
Si los jugadores ayudan a Helga sin alertar al parroquiano del rincón, ella les presta la llave del sótano sin cobrarles.

// Características de clase por nivel para D&D 5e (reglas PHB 2024: todas las subclases inician a Nivel 3)
// Estructura: CLASS_FEATURES[className][level] = [{name, desc}]

export const CLASS_FEATURES = {
  'Bárbaro': {
    1:  [
      { name: 'Furia', desc: 'Acción bonus: bono de daño CaC con FUE, resistencia a contundente/perforante/cortante y ventaja en pruebas/salvaciones de FUE. Se mantiene hasta 10 min atacando, forzando salvación o usando acción bonus.' },
      { name: 'Defensa sin Armadura', desc: 'Sin armadura: CA = 10 + mod DES + mod CON (puedes usar escudo).' },
      { name: 'Maestría con Armas', desc: 'Domina las propiedades de maestría de 2 armas cuerpo a cuerpo (aumenta con el nivel).' },
    ],
    2:  [
      { name: 'Ataque Temerario', desc: 'Al hacer tu primer ataque del turno con FUE, gana ventaja en ataques de FUE hasta tu próximo turno, pero los ataques contra ti también tienen ventaja.' },
      { name: 'Sentido del Peligro', desc: 'Ventaja en salvaciones de DES salvo que estés incapacitado.' },
    ],
    3:  [
      { name: 'Subclase de Bárbaro', desc: 'Elige tu Senda Primitiva (Berserker, Corazón Salvaje, Árbol del Mundo, Fanático, etc.).' },
      { name: 'Conocimiento Primitivo', desc: 'Competencia en una habilidad adicional; en Furia puedes usar FUE para Acrobacias, Intimidación, Percepción, Sigilo y Supervivencia.' },
    ],
    4:  [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote (máx 20).' },
    ],
    5:  [
      { name: 'Ataque Adicional', desc: 'Puedes atacar dos veces con la acción Atacar.' },
      { name: 'Movimiento Rápido', desc: '+10 pies de velocidad sin armadura pesada.' },
    ],
    6:  [
      { name: 'Rasgo de Senda', desc: 'Segunda mejora de la subclase elegida en nv.3.' },
    ],
    7:  [
      { name: 'Instinto Salvaje', desc: 'Ventaja en iniciativa. Si eres sorprendido al inicio del combate puedes entrar en Rabia para actuar igualmente.' },
    ],
    8:  [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    9:  [
      { name: 'Crítico Brutal', desc: 'En golpes críticos en CaC, añade 1 dado extra de daño del arma (2 en nv.13, 3 en nv.17).' },
    ],
    10: [
      { name: 'Rasgo de Senda', desc: 'Tercera mejora de la subclase.' },
    ],
    11: [
      { name: 'Rabia Implacable', desc: 'Si caes a 0 PG mientras estás en Rabia, haz salvación CON CD 10 (o la mitad del daño recibido) para quedarte en 1 PG.' },
    ],
    12: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    13: [
      { name: 'Crítico Brutal', desc: '2 dados adicionales en golpes críticos CaC.' },
    ],
    14: [
      { name: 'Rasgo de Senda', desc: 'Cuarta mejora de la subclase.' },
    ],
    15: [
      { name: 'Poder Persistente', desc: 'La Rabia solo se puede detener voluntariamente o por incapacitación; el tiempo de combate ya no la finaliza.' },
    ],
    16: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    17: [
      { name: 'Crítico Brutal', desc: '3 dados adicionales en golpes críticos CaC.' },
    ],
    19: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    20: [
      { name: 'Campeón Primitivo', desc: '+4 FUE y CON (puede superar el máximo de 20). Usos de Rabia ilimitados.' },
    ],
  },

  'Bardo': {
    1:  [
      { name: 'Lanzamiento de Conjuros', desc: 'Conjuros preparados de Bardo usando CAR (tabla 2024).' },
      { name: 'Inspiración de Bardo', desc: 'Acción bonus: da a un aliado a 60 ft un dado de inspiración (d6→d12, dura 1 hora) que puede usar tras fallar una prueba d20.' },
    ],
    2:  [
      { name: 'Pericia', desc: 'Dobla el bono de competencia en 2 habilidades.' },
      { name: 'Aprendiz de Todo', desc: 'Añade la mitad de tu bono de competencia (redondeado abajo) a pruebas de habilidad sin competencia.' },
    ],
    3:  [
      { name: 'Subclase de Bardo', desc: 'Elige tu Colegio de Bardo (Conocimiento, Valor, Danza, Glamour, etc.).' },
    ],
    4:  [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    5:  [
      { name: 'Inspiración de Bardo d8', desc: 'El dado de Inspiración aumenta a d8.' },
      { name: 'Fuente de Inspiración', desc: 'Recuperas usos de Inspiración de Bardo en descansos cortos Y largos.' },
    ],
    6:  [
      { name: 'Rasgo de Colegio', desc: 'Segunda mejora de la subclase.' },
      { name: 'Contraencantamiento', desc: 'Reacción: ventaja en salvaciones contra conjuros a aliados cercanos.' },
    ],
    8:  [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    10: [
      { name: 'Inspiración de Bardo d10', desc: 'El dado de Inspiración aumenta a d10.' },
      { name: 'Secretos Mágicos', desc: 'Aprende 2 conjuros de cualquier lista de clase.' },
      { name: 'Conocimientos de Experto', desc: 'Dobla el bono de competencia en 2 habilidades o herramientas adicionales.' },
    ],
    12: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    14: [
      { name: 'Secretos Mágicos', desc: 'Aprende 2 conjuros adicionales de cualquier lista de clase.' },
      { name: 'Rasgo de Colegio', desc: 'Tercera mejora de la subclase.' },
    ],
    15: [
      { name: 'Inspiración de Bardo d12', desc: 'El dado de Inspiración aumenta a d12.' },
    ],
    16: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    18: [
      { name: 'Secretos Mágicos', desc: 'Aprende 2 conjuros adicionales de cualquier lista de clase.' },
    ],
    19: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    20: [
      { name: 'Inspiración Superior', desc: 'Si tiras iniciativa sin usos de Inspiración, recuperas 1.' },
    ],
  },

  'Clérigo': {
    1:  [
      { name: 'Lanzamiento de Conjuros', desc: 'Conjuros preparados de Clérigo usando SAB (tabla 2024).' },
      { name: 'Orden Divina', desc: 'Elige Protector (armadura pesada y armas marciales) o Taumaturgo (+1 truco y +SAB a Arcanos/Religión).' },
    ],
    2:  [
      { name: 'Canalizar Divinidad', desc: '2 usos (recupera 1 en descanso corto, todos en largo). Incluye Chispa Divina (curar/dañar) y Expulsar Muertos.' },
    ],
    3:  [
      { name: 'Subclase de Clérigo', desc: 'Elige tu Dominio Divino (Vida, Luz, Engaño, Guerra, etc.) y desbloquea sus conjuros y rasgos.' },
    ],
    4:  [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    5:  [
      { name: 'Destruir Muertos Vivientes', desc: 'Muertos vivientes con ND ≤ 1/2 son destruidos automáticamente por Expulsar Muertos.' },
    ],
    6:  [
      { name: 'Rasgo de Dominio', desc: 'Segunda mejora del dominio.' },
      { name: 'Canalizar Divinidad ×3', desc: '3 usos por descanso corto (a partir del nv.6 según subclase).' },
    ],
    7:  [
      { name: 'Conjuros de Dominio nv.4', desc: 'Nuevos conjuros de dominio siempre preparados.' },
    ],
    8:  [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
      { name: 'Destruir Muertos Vivientes', desc: 'Umbral sube a ND ≤ 1.' },
      { name: 'Golpe Divino / Potencia Divina', desc: '1/turno, bonus de daño 1d8 radiant (o del dominio) en ataques con arma.' },
    ],
    9:  [
      { name: 'Conjuros de Dominio nv.5', desc: 'Nuevos conjuros de dominio siempre preparados.' },
    ],
    10: [
      { name: 'Intervención Divina', desc: '1/semana: tira d100. Si sale ≤ nivel del clérigo, tu deidad interviene directamente.' },
    ],
    12: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    14: [
      { name: 'Destruir Muertos Vivientes', desc: 'Umbral sube a ND ≤ 2.' },
    ],
    16: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    17: [
      { name: 'Rasgo de Dominio', desc: 'Mejora final de subclase.' },
      { name: 'Destruir Muertos Vivientes', desc: 'Umbral sube a ND ≤ 3.' },
    ],
    19: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    20: [
      { name: 'Intervención Divina Mejorada', desc: 'La intervención divina ya no requiere tirada; siempre funciona.' },
    ],
  },

  'Druida': {
    1:  [
      { name: 'Lanzamiento de Conjuros', desc: 'Conjuros preparados de Druida usando SAB (tabla 2024).' },
      { name: 'Drúidico', desc: 'Conoces el idioma secreto druídico y tienes Hablar con los Animales siempre preparado.' },
      { name: 'Orden Primigenia', desc: 'Elige Mago (+1 truco y +SAB a Arcanos/Naturaleza) o Guardián (armadura media y armas marciales).' },
    ],
    2:  [
      { name: 'Forma Salvaje', desc: '2 usos (recupera 1 en descanso corto, todos en largo): acción bonus para transformarte en bestia (ND ≤ 1/4, escala con nivel) ganando PG temporales.' },
      { name: 'Compañero Salvaje', desc: 'Gasta un espacio o uso de Forma Salvaje para lanzar Encontrar Familiar (feérico).' },
    ],
    3:  [
      { name: 'Subclase de Druida', desc: 'Elige tu Círculo Druídico (Tierra, Luna, Mar, Estrellas, etc.).' },
    ],
    4:  [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
      { name: 'Forma Salvaje Mejorada', desc: 'Ahora incluye bestias con movimiento nadador (ND ≤ 1/2).' },
    ],
    6:  [
      { name: 'Rasgo de Círculo', desc: 'Segunda mejora de la subclase.' },
    ],
    8:  [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
      { name: 'Forma Salvaje Mejorada', desc: 'Ahora incluye bestias con movimiento volador (ND ≤ 1).' },
    ],
    9:  [
      { name: 'Conjuros de Círculo nv.5', desc: 'Nuevos conjuros de círculo siempre preparados.' },
    ],
    10: [
      { name: 'Rasgo de Círculo', desc: 'Tercera mejora de la subclase.' },
    ],
    12: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    14: [
      { name: 'Rasgo de Círculo', desc: 'Cuarta mejora de la subclase.' },
    ],
    16: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    18: [
      { name: 'Cuerpo Intemporal', desc: 'Envejeces 10 veces más lento. Ya no necesitas agua y comida.' },
      { name: 'Conjuros de Bestia', desc: 'Puedes lanzar conjuros en Forma Salvaje si no necesitan material.' },
    ],
    19: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    20: [
      { name: 'Archidruida', desc: 'Usos ilimitados de Forma Salvaje.' },
    ],
  },

  'Guerrero': {
    1:  [
      { name: 'Estilo de Combate', desc: 'Ganas una dote de Estilo de Combate (Arquería, Defensa, Duelo, Combate con Dos Armas, etc.).' },
      { name: 'Segundo Aliento', desc: '2 usos (escala hasta 4; recupera 1 en descanso corto): acción bonus para recuperar 1d10 + nivel PG.' },
      { name: 'Maestría con Armas', desc: 'Domina las propiedades de maestría de 3 armas (escala hasta 6).' },
    ],
    2:  [
      { name: 'Oleada de Acción', desc: '1/descanso corto (2 en nv.17): gana una acción adicional en tu turno (no puede usarse para la acción Magia).' },
      { name: 'Mente Táctica', desc: 'Al fallar una prueba de característica, gasta 1 uso de Segundo Aliento y suma 1d10.' },
    ],
    3:  [
      { name: 'Subclase de Guerrero', desc: 'Elige tu subclase (Maestro de Batalla, Campeón, Caballero Arcano, Guerrero Psi, etc.).' },
    ],
    4:  [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    5:  [
      { name: 'Ataque Adicional', desc: 'Puedes atacar dos veces con la acción Atacar.' },
    ],
    6:  [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    7:  [
      { name: 'Rasgo de Arquetipo', desc: 'Segunda mejora de la subclase.' },
    ],
    8:  [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    9:  [
      { name: 'Indomable', desc: '1/descanso largo (2 en nv.13, 3 en nv.17): repetir una salvación fallada.' },
    ],
    10: [
      { name: 'Rasgo de Arquetipo', desc: 'Tercera mejora de la subclase.' },
    ],
    11: [
      { name: 'Ataque Adicional ×3', desc: 'Puedes atacar tres veces con la acción Atacar.' },
    ],
    12: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    13: [
      { name: 'Indomable ×2', desc: '2 usos de Indomable por descanso largo.' },
    ],
    14: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    15: [
      { name: 'Rasgo de Arquetipo', desc: 'Cuarta mejora de la subclase.' },
    ],
    16: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    17: [
      { name: 'Oleada de Acción ×2', desc: 'Puedes usar Oleada de Acción 2 veces antes de descanso.' },
      { name: 'Indomable ×3', desc: '3 usos de Indomable por descanso largo.' },
    ],
    18: [
      { name: 'Rasgo de Arquetipo', desc: 'Quinta mejora de la subclase.' },
    ],
    19: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    20: [
      { name: 'Ataque Adicional ×4', desc: 'Puedes atacar cuatro veces con la acción Atacar.' },
    ],
  },

  'Mago': {
    1:  [
      { name: 'Lanzamiento de Conjuros', desc: 'Conjuros preparados de Mago usando INT (tabla 2024). Libro de conjuros con 6 conjuros de nv.1 iniciales.' },
      { name: 'Lanzamiento Ritual', desc: 'Puedes lanzar como ritual cualquier conjuro con etiqueta [R] de tu libro sin tenerlo preparado.' },
      { name: 'Recuperación Arcana', desc: '1/descanso largo (en descanso corto): recupera espacios de conjuro de suma ≤ nivel/2 (redondeado arriba).' },
    ],
    2:  [
      { name: 'Erudito', desc: 'Ganas Pericia (doble competencia) en una habilidad académica en la que seas competente (Arcanos, Historia, Investigación, Medicina, Naturaleza o Religión).' },
    ],
    3:  [
      { name: 'Subclase de Mago', desc: 'Elige tu Escuela/Tradición Arcana (Abjuración, Adivinación, Evocación, Ilusión, etc.).' },
    ],
    4:  [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    6:  [
      { name: 'Rasgo de Tradición', desc: 'Segunda mejora de la subclase.' },
    ],
    8:  [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    10: [
      { name: 'Rasgo de Tradición', desc: 'Tercera mejora de la subclase.' },
    ],
    12: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    14: [
      { name: 'Rasgo de Tradición', desc: 'Cuarta mejora de la subclase.' },
    ],
    16: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    18: [
      { name: 'Dominio de Conjuro', desc: 'Elige 2 conjuros de nv.1-2: puedes lanzarlos sin gastar casilla (1/descanso largo cada uno).' },
    ],
    19: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    20: [
      { name: 'Firma de Hechizo', desc: 'Elige 2 conjuros de nv.3: puedes lanzarlos sin gastar casilla.' },
    ],
  },

  'Monje': {
    1:  [
      { name: 'Defensa sin Armadura', desc: 'Sin armadura ni escudo: CA = 10 + mod DES + mod SAB.' },
      { name: 'Artes Marciales', desc: 'Ataques sin arma y armas de monje usan DES o FUE; dado de daño empieza en d6 (d6 nv.1-4, d8 nv.5-10, d10 nv.11-16, d12 nv.17+). Acción bonus: 1 golpe sin arma.' },
    ],
    2:  [
      { name: 'Enfoque del Monje', desc: 'Puntos de Enfoque = nivel (recuperan en descanso corto). Ráfaga de Golpes, Defensa Paciente y Paso del Viento.' },
      { name: 'Movimiento sin Armadura', desc: '+10 ft de velocidad sin armadura (escala con nivel).' },
      { name: 'Metabolismo Sobrenatural', desc: '1/descanso largo al tirar iniciativa: recupera todos tus Puntos de Enfoque y tira tu dado de Artes Marciales + nivel para recuperar PG.' },
    ],
    3:  [
      { name: 'Subclase de Monje', desc: 'Elige tu Tradición Monástica (Mano Abierta, Sombra, Elementos, Misericordia, etc.).' },
      { name: 'Desviar Ataques', desc: 'Reacción: reduce el daño de cualquier ataque contundente/perforante/cortante en 1d10 + DES + nivel. Si llega a 0, puedes gastar 1 Enfoque para redirigirlo.' },
    ],
    4:  [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
      { name: 'Caída Lenta', desc: 'Reacción: reduce daño de caída en 5 × nivel de monje.' },
    ],
    5:  [
      { name: 'Ataque Adicional', desc: 'Puedes atacar dos veces con la acción Atacar.' },
      { name: 'Golpe Aturdidor', desc: '1 ki: tras impacto CaC, la criatura debe superar salvación CON o quedará aturdida hasta tu próximo turno.' },
    ],
    6:  [
      { name: 'Golpes Ki-Empoderados', desc: 'Tus ataques sin arma se consideran mágicos a efectos de resistencias.' },
      { name: 'Rasgo de Tradición', desc: 'Segunda mejora de la subclase.' },
    ],
    7:  [
      { name: 'Evasión', desc: 'Salvación DES exitosa contra área de daño: sin daño. Fallida: daño a la mitad.' },
      { name: 'Tranquilidad', desc: 'Ventaja en salvaciones contra ser Encantado o Asustado.' },
    ],
    8:  [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    9:  [
      { name: 'Movimiento sin Armadura Mejorado', desc: 'Puedes correr por superficies verticales y por agua sin caer.' },
    ],
    10: [
      { name: 'Pureza del Cuerpo', desc: 'Inmune a enfermedades y venenos.' },
    ],
    11: [
      { name: 'Rasgo de Tradición', desc: 'Tercera mejora de la subclase.' },
    ],
    12: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    13: [
      { name: 'Lengua del Sol y la Luna', desc: 'Puedes comunicarte con cualquier criatura que tenga un idioma.' },
    ],
    14: [
      { name: 'Alma Diamantina', desc: 'Competencia en todas las salvaciones. 1/descanso largo, repite una salvación fallada.' },
    ],
    15: [
      { name: 'Cuerpo Intemporal', desc: 'Ya no necesitas comida, agua, ni aire. Envejeces 10 veces más lento.' },
    ],
    16: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    18: [
      { name: 'Cuerpo Vacío', desc: 'Gasta 4 ki: invisible 1 minuto. Resistencia a todos los daños menos fuerza. Astral Projection 1/descanso largo.' },
      { name: 'Rasgo de Tradición', desc: 'Cuarta mejora de la subclase.' },
    ],
    19: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    20: [
      { name: 'Ser Perfecto', desc: '+4 DES y SAB (pueden superar el máximo de 20).' },
    ],
  },

  'Paladín': {
    1:  [
      { name: 'Imponer Manos', desc: 'Acción bonus: reserva de curación = 5 × nivel de paladín. Gasta puntos para curar o 5 puntos para quitar Envenenado.' },
      { name: 'Lanzamiento de Conjuros', desc: 'Conjuros preparados de Paladín usando CAR desde Nivel 1 (tabla 2024).' },
      { name: 'Maestría con Armas', desc: 'Domina las propiedades de maestría de 2 armas con las que seas competente.' },
    ],
    2:  [
      { name: 'Estilo de Combate', desc: 'Ganas una dote de Estilo de Combate (o Guerrero Bendito).' },
      { name: 'Golpe del Paladín', desc: 'Tienes Golpe Divino siempre preparado y puedes lanzarlo 1 vez/descanso largo sin gastar espacio.' },
    ],
    3:  [
      { name: 'Subclase de Paladín', desc: 'Elige tu Juramento Sagrado (Devoción, Gloria, Antiguos, Venganza, etc.).' },
      { name: 'Canalizar Divinidad', desc: '2 usos (recupera 1 en descanso corto, todos en largo). Incluye Sentido Divino y opciones de tu Juramento.' },
    ],
    4:  [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    5:  [
      { name: 'Ataque Adicional', desc: 'Puedes atacar dos veces con la acción Atacar.' },
    ],
    6:  [
      { name: 'Aura de Protección', desc: '10 pies alrededor tuyo (30 en nv.18): los aliados añaden tu mod CAR (mínimo +1) a todas las salvaciones.' },
    ],
    7:  [
      { name: 'Rasgo de Juramento', desc: 'Segunda mejora del Juramento.' },
    ],
    8:  [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    9:  [
      { name: 'Conjuros de Juramento nv.5', desc: 'Nuevos conjuros de juramento siempre preparados.' },
    ],
    10: [
      { name: 'Aura de Valentía', desc: '10 pies (30 en nv.18): los aliados no pueden ser asustados mientras estés consciente.' },
    ],
    11: [
      { name: 'Golpe Divino Mejorado', desc: '3d8 de daño adicional en Golpe Divino.' },
    ],
    12: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    14: [
      { name: 'Purificación Táctil', desc: 'Gasta 1 uso de Imponer Manos para terminar un efecto de encantamiento o miedo en un aliado.' },
    ],
    15: [
      { name: 'Rasgo de Juramento', desc: 'Tercera mejora del Juramento.' },
    ],
    16: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    17: [
      { name: 'Aura Mejorada', desc: 'Las auras de Protección y Valentía aumentan a 30 pies.' },
    ],
    18: [
      { name: 'Rasgo de Juramento', desc: 'Cuarta mejora del Juramento.' },
    ],
    19: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    20: [
      { name: 'Forma Sagrada', desc: 'Acción: transformación de 1 minuto. +10 CA, visión en la oscuridad 120 pies, conjuros de curación doblan eficacia, aura de luz 30 pies. 1/descanso largo.' },
    ],
  },

  'Pícaro': {
    1:  [
      { name: 'Pericia', desc: 'Dobla el bono de competencia en 2 habilidades.' },
      { name: 'Ataque Furtivo', desc: '1d6 de daño extra (escala +1d6 cada 2 niveles) 1/turno con arma sutil o a distancia si tienes ventaja o un aliado adyacente al objetivo.' },
      { name: 'Jerga Ladrona', desc: 'Idioma secreto de ladrones y un idioma adicional.' },
      { name: 'Maestría con Armas', desc: 'Domina las propiedades de maestría de 2 armas con las que seas competente.' },
    ],
    2:  [
      { name: 'Acción Astuta', desc: 'Acción bonus: Esconderse, Destrabarse o Correr.' },
    ],
    3:  [
      { name: 'Subclase de Pícaro', desc: 'Elige tu subclase (Embaucador Arcano, Asesino, Cuchillo del Alma, Ladrón, etc.).' },
      { name: 'Apuntar con Firmeza', desc: 'Acción bonus (si no te moviste): ventaja en tu siguiente ataque del turno y tu velocidad pasa a 0.' },
    ],
    4:  [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    5:  [
      { name: 'Esquiva Sobrenatural', desc: 'Reacción: reduce a la mitad el daño de un ataque que te impacte.' },
    ],
    6:  [
      { name: 'Conocimientos de Experto', desc: 'Dobla el bono de competencia en 2 habilidades o herramientas adicionales.' },
    ],
    7:  [
      { name: 'Evasión', desc: 'Salvación DES exitosa contra área de daño: sin daño. Fallida: daño a la mitad.' },
    ],
    8:  [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    9:  [
      { name: 'Rasgo de Arquetipo', desc: 'Segunda mejora de la subclase.' },
    ],
    10: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    11: [
      { name: 'Mente Veloz', desc: 'Bonus action: puedes hacer una tirada de Engaño o Persuasión.' },
    ],
    12: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    13: [
      { name: 'Rasgo de Arquetipo', desc: 'Tercera mejora de la subclase.' },
    ],
    14: [
      { name: 'Ojo para el Ojo', desc: 'Conoces el lenguaje de los ladrones y puedes imitar voces y sonidos.' },
    ],
    15: [
      { name: 'Mente Escurridiza', desc: 'Competencia en salvaciones de SAB.' },
    ],
    16: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    17: [
      { name: 'Rasgo de Arquetipo', desc: 'Cuarta mejora de la subclase.' },
    ],
    18: [
      { name: 'Esquiva Inasible', desc: 'Los atacantes no tienen ventaja por flanquearte. No pueden atacarte con ventaja salvo por incapacitación.' },
    ],
    19: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    20: [
      { name: 'Golpe de Suerte', desc: '1/turno: si fallas un ataque o el objetivo supera una salvación, puedes forzar una nueva tirada.' },
    ],
  },

  'Hechicero': {
    1:  [
      { name: 'Lanzamiento de Conjuros', desc: 'Conjuros preparados de Hechicero usando CAR (tabla 2024).' },
      { name: 'Hechicería Innata', desc: '2/descanso largo (acción bonus, 1 min): +1 a la CD de tus conjuros de Hechicero y ventaja en tiradas de ataque de conjuro.' },
    ],
    2:  [
      { name: 'Fuente de Magia', desc: 'Puntos de hechicería = nivel. Convierte espacios en puntos o crea espacios nuevos.' },
      { name: 'Metamagia', desc: 'Elige 2 opciones de Metamagia para modificar tus conjuros (2 más en nv.10 y nv.17).' },
    ],
    3:  [
      { name: 'Subclase de Hechicero', desc: 'Elige tu Origen de Hechicero (Hechicería Aberrante, Alma Mecánica, Linaje Dracónico, Magia Salvaje, etc.).' },
    ],
    4:  [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    6:  [
      { name: 'Rasgo de Origen', desc: 'Segunda mejora del origen.' },
    ],
    8:  [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    10: [
      { name: 'Metamagia Adicional', desc: 'Aprende 1 opción adicional de Metamagia.' },
    ],
    12: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    14: [
      { name: 'Rasgo de Origen', desc: 'Tercera mejora del origen.' },
    ],
    16: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    17: [
      { name: 'Metamagia Adicional', desc: 'Aprende 1 opción adicional de Metamagia.' },
    ],
    18: [
      { name: 'Rasgo de Origen', desc: 'Cuarta mejora del origen.' },
    ],
    19: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    20: [
      { name: 'Restauración de Hechicería', desc: '4/descanso largo: recupera 4 puntos de hechicería.' },
    ],
  },

  'Brujo': {
    1:  [
      { name: 'Invocaciones Místicas', desc: 'Aprende 1 invocación en Nv. 1 (incluye Pacto de la Hoja, Cadena o Tomo); aumenta a 3 en Nv. 2 y escala hasta 10.' },
      { name: 'Magia de Pacto', desc: 'Conjuros preparados de Brujo usando CAR (tabla 2024). Espacios se recuperan en descanso corto.' },
    ],
    2:  [
      { name: 'Astucia Mágica', desc: '1/descanso largo (1 minuto de rito): recupera hasta la mitad de tus espacios de Magia de Pacto.' },
    ],
    3:  [
      { name: 'Subclase de Brujo', desc: 'Elige tu Patrón Sobrenatural (Archifey, Celestial, Demonio, Gran Antiguo, etc.) y recibe sus conjuros siempre preparados.' },
    ],
    4:  [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    5:  [
      { name: 'Dones Místicos (×3)', desc: 'Número de invocaciones aumenta a 3.' },
    ],
    6:  [
      { name: 'Rasgo de Patrón', desc: 'Segunda mejora del Patrón.' },
    ],
    7:  [
      { name: 'Dones Místicos (×4)', desc: 'Número de invocaciones aumenta a 4.' },
    ],
    8:  [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    9:  [
      { name: 'Dones Místicos (×5)', desc: 'Número de invocaciones aumenta a 5.' },
    ],
    10: [
      { name: 'Rasgo de Patrón', desc: 'Tercera mejora del Patrón.' },
    ],
    11: [
      { name: 'Magia Mística', desc: 'Conjuros de nv.6 disponibles 1/descanso largo sin gastar casilla.' },
    ],
    12: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    13: [
      { name: 'Magia Mística nv.7', desc: 'Conjuros de nv.7 disponibles 1/descanso largo sin gastar casilla.' },
    ],
    14: [
      { name: 'Rasgo de Patrón', desc: 'Cuarta mejora del Patrón.' },
    ],
    15: [
      { name: 'Magia Mística nv.8', desc: 'Conjuros de nv.8 disponibles 1/descanso largo sin gastar casilla.' },
    ],
    16: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    17: [
      { name: 'Magia Mística nv.9', desc: 'Conjuros de nv.9 disponibles 1/descanso largo sin gastar casilla.' },
    ],
    19: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    20: [
      { name: 'Ser Etérico', desc: 'Puedes lanzar Proyección Astral 1/descanso largo sin gastar casilla.' },
    ],
  },

  'Explorador': {
    1:  [
      { name: 'Lanzamiento de Conjuros', desc: 'Conjuros preparados de Explorador usando SAB desde Nivel 1 (tabla 2024).' },
      { name: 'Enemigo Predilecto', desc: 'Tienes Marca del Cazador siempre preparada y puedes lanzarla sin espacio 2 veces/descanso largo (escala hasta 6).' },
      { name: 'Maestría con Armas', desc: 'Domina las propiedades de maestría de 2 armas con las que seas competente.' },
    ],
    2:  [
      { name: 'Explorador Hábil', desc: 'Ganas Pericia en 1 habilidad y conoces 2 idiomas adicionales.' },
      { name: 'Estilo de Combate', desc: 'Ganas una dote de Estilo de Combate (Arquería, Defensa, Duelo, Combate con Dos Armas, o Guerrero Druídico).' },
    ],
    3:  [
      { name: 'Subclase de Explorador', desc: 'Elige tu subclase (Maestro de Bestias, Errante Feérico, Acechador Sombrío, Cazador, etc.).' },
    ],
    4:  [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    5:  [
      { name: 'Ataque Adicional', desc: 'Puedes atacar dos veces con la acción Atacar.' },
    ],
    6:  [
      { name: 'Enemigo Favorito Adicional', desc: 'Elige un nuevo tipo de enemigo favorito.' },
      { name: 'Explorador Natural Adicional', desc: 'Elige un nuevo tipo de terreno favorito.' },
    ],
    7:  [
      { name: 'Rasgo de Arquetipo', desc: 'Segunda mejora de la subclase.' },
    ],
    8:  [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
      { name: 'Paso de la Tierra', desc: 'Terreno difícil no mágico no cuesta movimiento extra.' },
    ],
    10: [
      { name: 'Enemigo Favorito Adicional', desc: 'Elige un nuevo tipo de enemigo favorito.' },
      { name: 'Esconder en Pleno Apogeo', desc: 'Puedes intentar esconderte cuando solo estás ligeramente oscurecido.' },
    ],
    11: [
      { name: 'Rasgo de Arquetipo', desc: 'Tercera mejora de la subclase.' },
    ],
    12: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    14: [
      { name: 'Desvanecerse', desc: '1/turno: la acción Esconderse no consume tu acción completa; puede hacerse como acción bonus.' },
    ],
    15: [
      { name: 'Rasgo de Arquetipo', desc: 'Cuarta mejora de la subclase.' },
    ],
    16: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    18: [
      { name: 'Sentidos Salvajes', desc: 'No puedes ser sorprendido mientras estés consciente. Visión ciega 30 pies.' },
    ],
    19: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    20: [
      { name: 'Asesino de Enemigos', desc: '1/turno: ventaja en ataques contra enemigos favoritos, y si impactas añade tu mod SAB al daño.' },
    ],
  },

  'Artificiero': {
    1:  [
      { name: 'Perspicacia Mágica', desc: 'SAB o INT para identificar conjuros o determinar si un objeto es mágico. 2/descanso largo.' },
      { name: 'Herramientas Mágicas', desc: 'Si usas una herramienta artesana como catalizador de conjuro, puedes preparar conjuros con INT.' },
    ],
    2:  [
      { name: 'Infundir Objeto', desc: 'Puedes infundir objetos mundanos con propiedades mágicas. Número de infusiones conocidas y activas escala con el nivel.' },
    ],
    3:  [
      { name: 'Especialización de Artificiero', desc: 'Elige subclase: Armero, Artillero, Herrero de Batalla, Alquimista.' },
      { name: 'El Buen Artesano', desc: 'Puedes crear objetos simples (cuerdas, herramientas básicas) con materiales a mano.' },
    ],
    4:  [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    5:  [
      { name: 'Arma del Pacto Arcano', desc: 'Cualquier arma que empuñes se convierte en un arma mágica +1.' },
    ],
    6:  [
      { name: 'Especialización Adicional', desc: 'Segunda mejora de la subclase.' },
    ],
    7:  [
      { name: 'Destello del Genio', desc: 'Al preparar conjuros, también preparas uno de INT (hasta 9 conjuros preparados adicionales).' },
    ],
    8:  [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    10: [
      { name: 'Infundir Objetos (mejorado)', desc: 'Puedes tener más infusiones activas simultáneamente.' },
    ],
    11: [
      { name: 'Especialización Adicional', desc: 'Tercera mejora de la subclase.' },
    ],
    12: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    14: [
      { name: 'Alma del Artificiero', desc: 'Resistencia a daño conjuro, y puedes usar reacción para dar a un aliado ventaja en salvación de conjuro.' },
    ],
    15: [
      { name: 'Especialización Adicional', desc: 'Cuarta mejora de la subclase.' },
    ],
    16: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    18: [
      { name: 'Magia de la Mente', desc: 'Puedes lanzar conjuros de nv.1-5 del libro de hechizos del mago usando tu catalizador.' },
    ],
    19: [
      { name: 'Mejora de Característica', desc: '+2 a una característica, o +1 a dos, o un dote.' },
    ],
    20: [
      { name: 'Alma de la Magia de Armas', desc: 'Tus armas infundidas se convierten en +3. Puedes usar acción bonus para restaurar 2d6 PG a una criatura dentro de 30 pies.' },
    ],
  },
};

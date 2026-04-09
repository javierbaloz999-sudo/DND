// Características de clase por nivel para todas las clases de D&D 5e
// Estructura: CLASS_FEATURES[className][level] = [{name, desc}]

export const CLASS_FEATURES = {
  'Bárbaro': {
    1:  [
      { name: 'Rabia', desc: 'Bonus de daño CaC, resistencia a daño contundente/perforante/cortante, ventaja en FUE. Usos: 2 (nv.1), escala hasta ilimitado (nv.20).' },
      { name: 'Defensa sin Armadura', desc: 'Sin armadura: CA = 10 + mod DES + mod CON.' },
    ],
    2:  [
      { name: 'Ataque Temerario', desc: '1 vez por turno, ventaja en el primer ataque de FUE, pero enemigos tienen ventaja contra ti hasta tu próximo turno.' },
      { name: 'Sentido del Peligro', desc: 'Ventaja en salvaciones de DES contra efectos que puedas ver (trampas, conjuros).' },
    ],
    3:  [
      { name: 'Senda del Bárbaro Primitivo', desc: 'Elige subclase: Berserker, Guerrero Totem, etc. Otorga capacidades adicionales.' },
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
      { name: 'Lanzamiento de Conjuros', desc: 'Conjuros de Bardo usando CAR. Concentración disponible desde nv.1.' },
      { name: 'Inspiración de Bardo', desc: 'Bonus action: da a otra criatura un dado de inspiración (d6→d12 según nivel) para añadir a tirada. Usos = mod CAR/descanso largo.' },
    ],
    2:  [
      { name: 'Todoterreno', desc: 'Competencia en la mitad de habilidades en las que no eres competente.' },
      { name: 'Canción de Descanso', desc: 'Durante el descanso corto, los aliados que usen Dados de Golpe recuperan PG adicional.' },
    ],
    3:  [
      { name: 'Colegio de Bardo', desc: 'Elige subclase: Valor, Conocimiento, etc.' },
      { name: 'Conocimientos de Experto', desc: 'Dobla el bono de competencia en 2 habilidades o herramientas.' },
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
      { name: 'Lanzamiento de Conjuros', desc: 'Conjuros de Clérigo usando SAB. Prepara SAB + nivel de clérigo conjuros.' },
      { name: 'Dominio Divino', desc: 'Elige dominio: Vida, Luz, Trickery, War, etc. Otorga conjuros de dominio y rasgos.' },
    ],
    2:  [
      { name: 'Canalizar Divinidad', desc: '1 uso/descanso corto. Efectos dependen del dominio. Todos: Expulsar Muertos.' },
    ],
    3:  [
      { name: 'Canalizar Divinidad ×2', desc: '2 usos de Canalizar Divinidad por descanso corto.' },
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
      { name: 'Lanzamiento de Conjuros', desc: 'Conjuros de Druida usando SAB. Prepara SAB + nivel de druida conjuros.' },
      { name: 'Drúidico', desc: 'Conoces el idioma secreto druídico y puedes dejar mensajes en naturaleza.' },
    ],
    2:  [
      { name: 'Forma Salvaje', desc: '2/descanso corto: transfórmate en bestia con ND ≤ 1/4 (sin movimiento volador ni nadador). Escala con nivel.' },
      { name: 'Círculo Druídico', desc: 'Elige subclase: Luna, Tierra, Sueños, etc.' },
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
      { name: 'Estilo de Combate', desc: 'Elige un estilo: Arquería (+2 ataques a distancia), Defensa (+1 CA con armadura), Duelo (+2 daño CaC 1 mano), Armas en Dos Manos (repite 1/2 en daño), etc.' },
      { name: 'Segundo Aliento', desc: '1/descanso corto: acción bonus, recupera 1d10 + nivel de guerrero PG.' },
    ],
    2:  [
      { name: 'Oleada de Acción', desc: '1/descanso corto (2 en nv.17): en tu turno puedes tomar una acción adicional.' },
    ],
    3:  [
      { name: 'Arquetipo Marcial', desc: 'Elige subclase: Campeón, Maestro de Batalla, Caballero Mágico, etc.' },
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
      { name: 'Lanzamiento de Conjuros', desc: 'Conjuros de Mago usando INT. Libro de conjuros con 6 conjuros de nv.1 iniciales.' },
      { name: 'Recuperación Arcana', desc: '1/descanso largo: recupera casillas de conjuro de valor total ≤ nivel/2 (redondeado arriba).' },
    ],
    2:  [
      { name: 'Tradición Arcana', desc: 'Elige subclase: Evocación, Abjuración, Ilusión, Transmutación, Nigromancia, Adivinación, etc.' },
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
      { name: 'Artes Marciales', desc: 'Los ataques CaC sin arma usan DES o FUE. Daño de golpe sin arma = dado de artes marciales (d4 nv.1-4, d6 nv.5-10, d8 nv.11-16, d10 nv.17+).' },
    ],
    2:  [
      { name: 'Ki', desc: 'Puntos de ki = nivel de monje. Usos: Ofensiva de Ráfaga, Paso del Viento, Paciencia del Paciente.' },
      { name: 'Movimiento sin Armadura', desc: '+10 pies de velocidad sin armadura (+5 más cada 4 niveles).' },
    ],
    3:  [
      { name: 'Tradición Monástica', desc: 'Elige subclase: Cuatro Elementos, Puño Abierto, Sombra, etc.' },
      { name: 'Desviar Proyectiles', desc: 'Reacción: reduce daño de ataque a distancia con proyectil. Si reduces a 0, devuelves el proyectil.' },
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
      { name: 'Sentido Divino', desc: '1 + mod CAR veces/descanso largo: detectas celestiales, infernales y no muertos en 60 pies.' },
      { name: 'Imponer Manos', desc: 'Reserva de curación = 5 × nivel de paladín. Gasta puntos para curar o neutralizar enfermedad/veneno.' },
    ],
    2:  [
      { name: 'Estilo de Combate', desc: 'Elige un estilo: Defensa, Duelo, Gran Arma, Protección.' },
      { name: 'Lanzamiento de Conjuros', desc: 'Conjuros de Paladín usando CAR. Preparas CAR + nivel de paladín conjuros.' },
      { name: 'Golpe Divino', desc: 'Gasta casilla de conjuro cuando impactas: añade 2d8 por nivel de la casilla de daño radiante (o de la criatura elegida).' },
    ],
    3:  [
      { name: 'Juramento Sagrado', desc: 'Elige subclase: Devoción, Antiguos, Venganza, Corona, Redención, etc.' },
      { name: 'Salud Divina', desc: 'Inmune a las enfermedades.' },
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
      { name: 'Conocimientos de Experto', desc: 'Dobla el bono de competencia en 2 habilidades o herramientas.' },
      { name: 'Ataque Furtivo', desc: '1d6 de daño extra (escala 1d6 por 2 niveles) si tienes ventaja o un aliado adyacente al objetivo. Una vez por turno.' },
      { name: 'Jerga Ladrona', desc: 'Idioma secreto de ladrones para comunicarte en código.' },
    ],
    2:  [
      { name: 'Acción Astuta', desc: 'Bonus action: Esconderse, Desengancharse o Correr.' },
    ],
    3:  [
      { name: 'Arquetipo de Pícaro', desc: 'Elige subclase: Ladrón, Asesino, Embaucador Arcano, Espía, etc.' },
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
      { name: 'Lanzamiento de Conjuros', desc: 'Conjuros de Hechicero usando CAR. Número limitado de conjuros conocidos.' },
      { name: 'Origen de Hechicero', desc: 'Elige subclase: Linaje Dracónico, Magia Salvaje, Alma de Tormenta, etc.' },
    ],
    2:  [
      { name: 'Fuente de Magia', desc: 'Puntos de hechicería = nivel de hechicero. Convierte casillas en puntos o puntos en casillas. Metamagia a partir de nv.3.' },
    ],
    3:  [
      { name: 'Metamagia', desc: 'Elige 2 opciones de Metamagia (elige 2 más en nv.10): Hechizo Cuidadoso, Distante, Empoderado, Extendido, Elevado, Sutil, Gemelar, Transmutado.' },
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
      { name: 'Patrón Sobrenatural', desc: 'Elige subclase: el Archifey, el Gran Antiguo, el Demonio, el Genio, etc.' },
      { name: 'Magia de Pacto', desc: 'Conjuros de Brujo usando CAR. Casillas de conjuro se recuperan en descanso corto.' },
    ],
    2:  [
      { name: 'Dones Místicos', desc: 'Elige 1 invocación eldritch (2 más por nivel hasta nv.15 en total). Amplían tus poderes del pacto.' },
    ],
    3:  [
      { name: 'Boon del Pacto', desc: 'Elige: Boon of the Blade (arma mágica), Boon of the Chain (familiar superior), Boon of the Tome (grimorios con cantrips).' },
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
      { name: 'Enemigo Favorito', desc: 'Elige un tipo de enemigo: ventaja en Supervivencia para rastrearlos, INT para recordar su información, y aprende un idioma.' },
      { name: 'Explorador Natural', desc: 'Elige un tipo de terreno: ventaja en INT/SAB relacionadas, doble velocidad, no te pierdes, alerta extra vs emboscadas.' },
    ],
    2:  [
      { name: 'Estilo de Combate', desc: 'Elige un estilo: Arquería, Defensa, Duelo, Mano y Arma.' },
      { name: 'Lanzamiento de Conjuros', desc: 'Conjuros de Explorador usando SAB.' },
    ],
    3:  [
      { name: 'Conciencia Primaria', desc: 'Gasta casilla: percibe dónde hay celestiales, infernales, etc. en 1 milla × nivel.' },
      { name: 'Arquetipo de Explorador', desc: 'Elige subclase: Cazador, Maestro de Bestias, Acechador del Horizonte, etc.' },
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

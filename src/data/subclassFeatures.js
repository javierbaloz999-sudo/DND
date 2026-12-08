// Características de subclase por nivel (reglas D&D 5e 2024: todas las subclases inician a Nivel 3)
// Estructura: SUBCLASS_FEATURES[className][subclassName][level] = [{name, desc}]

export const SUBCLASS_FEATURES = {
  "Artificiero": {
    "Alquimista": {
      "3": [
        {
          "name": "Herramientas de Alquimista",
          "desc": "Competencia con herramientas de alquimista. Puedes usarlas como foco de conjuro."
        },
        {
          "name": "Elixir Experimental",
          "desc": "Al terminar un descanso largo creas gratuitamente un número de elixires mágicos igual a tu bonificador de competencia. Efectos aleatorios: curación, velocidad, resistencia, valentía, vuelo o transformación."
        }
      ],
      "5": [
        {
          "name": "Elixir Experimental Mejorado",
          "desc": "Cuando lanzas un conjuro de curación, el objetivo también gana los beneficios de un elixir experimental."
        }
      ],
      "9": [
        {
          "name": "Alma Alquímica",
          "desc": "Ganas resistencia al ácido, veneno o necrótico (elige uno). Inmunidad a la condición envenenado."
        }
      ],
      "15": [
        {
          "name": "Maestro Alquímico",
          "desc": "Puedes lanzar Reparar, Purificar Alimentos y Bebidas, Detectar Veneno y Enfermedad, y Curación Menor sin gastar conjuros."
        }
      ]
    },
    "Artillero": {
      "3": [
        {
          "name": "Herramientas de Herrero",
          "desc": "Competencia con herramientas de herrero. Puedes usarlas como foco de conjuro."
        },
        {
          "name": "Cañón Arcano",
          "desc": "Acción: crea un cañón mágico pequeño o diminuto en tu mano o en una superficie a 5 pies. Tipos: Flamethrower (cono 15 pies, 2d8 fuego), Force Ballista (1d8 fuerza), Protector (escudo temporal a criaturas cercanas). Puedes activarlo con una acción adicional."
        }
      ],
      "5": [
        {
          "name": "Escudo Arcano",
          "desc": "Cuando recibes daño, puedes usar tu reacción para ganar resistencia a ese daño (1/descanso largo)."
        }
      ],
      "9": [
        {
          "name": "Golpe Explosivo",
          "desc": "Cuando activas tu cañón, puedes ordenarle que dispare dos veces en lugar de una."
        }
      ],
      "15": [
        {
          "name": "Cañón Maestro",
          "desc": "Puedes tener dos cañones arcanos activos a la vez."
        }
      ]
    },
    "Armero": {
      "3": [
        {
          "name": "Herramientas de Herrero",
          "desc": "Competencia con herramientas de herrero. Puedes usarlas como foco de conjuro."
        },
        {
          "name": "Armadura Arcana",
          "desc": "Puedes usar tu acción para infundir magia en una armadura que estés vistiendo. La armadura actúa como foco de conjuro, no puede ser retirada involuntariamente, reemplaza la mano libre para conjuros, y te permite dormir con ella sin penalización."
        }
      ],
      "5": [
        {
          "name": "Ataque Adicional",
          "desc": "Puedes atacar dos veces con la acción Atacar."
        }
      ],
      "9": [
        {
          "name": "Mejoras de Armadura",
          "desc": "Tu armadura arcana gana mejoras adicionales a elegir de la lista de infusiones."
        }
      ],
      "15": [
        {
          "name": "Armadura Perfeccionada",
          "desc": "Tu armadura arcana gana una reacción para reducir el daño recibido a la mitad (1/turno). Además, las criaturas a 30 pies que ataquen a alguien que no seas tú tienen desventaja."
        }
      ]
    },
    "Herrero de Batalla": {
      "3": [
        {
          "name": "Herramientas de Herrero",
          "desc": "Competencia con herramientas de herrero. Puedes usarlas como foco de conjuro."
        },
        {
          "name": "Arma de Acero",
          "desc": "Creas el Acero, un compañero de construcción mágica con estadísticas basadas en tu nivel. Actúa en tu turno (acción adicional) y comparte tu bonificador de competencia. Puede añadir tu modificador de INT a sus ataques y daño."
        }
      ],
      "5": [
        {
          "name": "Extra Attack",
          "desc": "Puedes atacar dos veces con la acción Atacar; uno de los ataques puede ser del Acero."
        }
      ],
      "9": [
        {
          "name": "Acero Arcano",
          "desc": "El Acero puede lanzar conjuros. Puedes gastar tus espacios de conjuro para que el Acero lance conjuros de tu lista de artificiero."
        }
      ],
      "15": [
        {
          "name": "Mejoras de Combate Mejoradas",
          "desc": "El Acero gana resistencia a todos los daños no mágicos. También puedes usar al Acero como foco de conjuro."
        }
      ]
    }
  },
  "Bárbaro": {
    "Berserker": {
      "3": [
        {
          "name": "Frenesí",
          "desc": "Al entrar en Rabia puedes frenetizarte. Durante la rabia puedes hacer un ataque de arma adicional como acción adicional cada turno. Al terminar la rabia, sufres un nivel de Agotamiento."
        }
      ],
      "6": [
        {
          "name": "Presencia Intimidante",
          "desc": "Acción: aterroriza a una criatura a 30 pies (salvación SAB CD 8+prof+CAR). Efecto: asustada hasta el inicio de tu siguiente turno. Fallar inmuniza durante 24h."
        }
      ],
      "10": [
        {
          "name": "Mente Imperturbable",
          "desc": "Ventaja en salvaciones contra ser asustado o encantado. Durante la ragia eres inmune a ambas condiciones."
        }
      ],
      "14": [
        {
          "name": "Furia Vengativa",
          "desc": "Cuando eres golpeado mientras estás en Rabia, puedes usar tu reacción para hacer un ataque de arma cuerpo a cuerpo."
        }
      ]
    },
    "Guerrero Tótem": {
      "3": [
        {
          "name": "Espíritu Tótem",
          "desc": "Elige un tótem animal. Oso: resistencia a todo el daño durante la rabia. Águila: esquivar ataques de oportunidad, ventaja en Percepción. Lobo: tus aliados tienen ventaja en ataques contra enemigos adyacentes a ti."
        }
      ],
      "6": [
        {
          "name": "Aspecto del Tótem",
          "desc": "Ganas un beneficio pasivo según tu tótem. Oso: +2 FUE. Águila: no puedes ser sorprendido, ves hasta 1 milla perfectamente. Lobo: puedes rastrear a paso normal."
        }
      ],
      "10": [
        {
          "name": "Caminante Espiritual",
          "desc": "Puedes lanzar Comunión con la Naturaleza sin gastar conjuro, como si fueras un hechicero de nivel 3."
        }
      ],
      "14": [
        {
          "name": "Cuerpo del Tótem",
          "desc": "El beneficio de tu espíritu tótem de nv.3 es más poderoso. Oso: el daño reducido también aplica a aliados adyacentes. Águila: puedes volar a tu velocidad. Lobo: derribas al objetivo con cada golpe crítico."
        }
      ]
    },
    "Ancestro Ancestral": {
      "3": [
        {
          "name": "Espíritu Ancestral",
          "desc": "Al entrar en rabia, los espíritus de tus antepasados te rodean. Una vez por turno cuando haces un ataque, un espíritu puede atacar a otro enemigo a 30 pies (1d6+mod FUE daño necrótico/radiante)."
        },
        {
          "name": "Consultar a los Antepasados",
          "desc": "Puedes lanzar Augury y Clairvoyance sin gastar conjuro (prof/descanso largo)."
        }
      ],
      "6": [
        {
          "name": "Compañeros Espectrales",
          "desc": "Cuando usas la característica Espíritu Ancestral, el objetivo tiene desventaja en ataques que no sean contra ti hasta el inicio de tu siguiente turno."
        }
      ],
      "10": [
        {
          "name": "Muertos del Pasado",
          "desc": "Puedes lanzar Augury y Clairvoyance a voluntad sin gastar conjuro, siempre que estés en rabia."
        }
      ],
      "14": [
        {
          "name": "Venganza de los Caídos",
          "desc": "Al entrar en rabia, los espíritus ancestrales te conceden ventaja en todas las tiradas de ataque durante el primer turno."
        }
      ]
    },
    "Tormenta Desatada": {
      "3": [
        {
          "name": "Tormenta del Alma",
          "desc": "Al entrar en rabia, generas aura de 10 pies de relámpagos. Criaturas hostiles dentro sufren 1d6 daño de relámpago al inicio de su turno."
        },
        {
          "name": "Relámpago Rugiente",
          "desc": "Cuando dañas a una criatura durante la rabia, puedes forzar una salvación de FUE (CD 8+prof+FUE) o la empujas 20 pies."
        }
      ],
      "6": [
        {
          "name": "Rugido de la Tormenta",
          "desc": "Cuando te dañan durante la rabia, puedes usar tu reacción para hacer que el atacante sufra 2d6 daño de relámpago."
        }
      ],
      "10": [
        {
          "name": "Espíritu de la Tormenta",
          "desc": "Ganas resistencia al daño de relámpago y trueno, y eres inmune a ser dejado en tierra."
        }
      ],
      "14": [
        {
          "name": "Furia de la Tormenta",
          "desc": "Cuando terminas tu turno en rabia, puedes forzar a todas las criaturas a 5 pies a hacer salvación de FUE (CD 8+prof+FUE) o sufrir 2d6 daño de relámpago."
        }
      ]
    }
  },
  "Bardo": {
    "Valor": {
      "3": [
        {
          "name": "Conjuros Adicionales",
          "desc": "Agregados a tu lista: Escudo, Golpe Ardiente (nv.3); Ráfaga de Viento, Arma Espiritual (nv.5); Tormenta Ígnea, Libertad de Movimiento (nv.7); Muro de Fuego, Armadura de Zurcidos (nv.9)."
        },
        {
          "name": "Competencia de Combate",
          "desc": "Ganas competencia con armaduras medias, escudos y armas marciales."
        },
        {
          "name": "Inspiración de Combate",
          "desc": "Tu Inspiración de Bardo puede usarse también para añadir el dado a una tirada de daño o a la CA contra un ataque."
        }
      ],
      "6": [
        {
          "name": "Ataque Adicional",
          "desc": "Puedes atacar dos veces con la acción Atacar."
        }
      ],
      "14": [
        {
          "name": "Magia de Batalla",
          "desc": "Cuando usas tu acción para lanzar un conjuro, puedes hacer un ataque con arma como acción adicional."
        }
      ]
    },
    "Conocimiento": {
      "3": [
        {
          "name": "Conocimientos Especializados",
          "desc": "Ganas competencia en tres habilidades a tu elección."
        },
        {
          "name": "Secretos Mágicos de Bono",
          "desc": "Aprendes dos conjuros de cualquier clase."
        },
        {
          "name": "Palabras Cortantes",
          "desc": "Puedes gastar una Inspiración de Bardo para restar el dado a una tirada de ataque, salvación o habilidad de una criatura a 60 pies (reacción, antes del resultado)."
        }
      ],
      "6": [
        {
          "name": "Magia de Pícaro",
          "desc": "Ganas competencia con herramientas de ladrón, y las habilidades Acción Hábil y Ataque Furtivo (dado = mitad de tu nivel de bardo)."
        }
      ],
      "14": [
        {
          "name": "Conocimiento Sin Par",
          "desc": "Cuando fallas una prueba de habilidad, puedes gastar un uso de Inspiración de Bardo para añadir el dado al resultado. Puedes hacerlo después de ver el resultado."
        }
      ]
    },
    "Espadas": {
      "3": [
        {
          "name": "Competencia con Armas",
          "desc": "Ganas competencia con armas marciales y armaduras medias."
        },
        {
          "name": "Floritura de Combate",
          "desc": "Aprendes dos maniobras de Floritura que puedes realizar al atacar. Usan los dados de Inspiración de Bardo para su efecto."
        }
      ],
      "6": [
        {
          "name": "Ataque Adicional",
          "desc": "Puedes atacar dos veces con la acción Atacar."
        }
      ],
      "14": [
        {
          "name": "Maestría con la Hoja",
          "desc": "Cuando lanzas un conjuro que requiere acción, puedes hacer un ataque adicional con arma como acción adicional."
        }
      ]
    },
    "Susurros": {
      "3": [
        {
          "name": "Psíquico de las Sombras",
          "desc": "Una vez por turno al dañar a una criatura, puedes gastar un uso de Inspiración para añadir 2d6 daño psíquico adicional. La criatura también está asustada de ti hasta el inicio de tu siguiente turno."
        },
        {
          "name": "Palabras de Terror",
          "desc": "Acción: 1 minuto de conversación para asustar a un humanoide. Salvación SAB CD (8+prof+CAR) o asustado durante 1 hora. Sin recuerdo del intento si falla."
        }
      ],
      "6": [
        {
          "name": "Manto de los Susurros",
          "desc": "Cuando un humanoide muere a 30 pies, puedes capturar su sombra. Ganas competencia en una habilidad que el muerto tuviera, y puedes adoptar su apariencia durante 1 hora."
        }
      ],
      "14": [
        {
          "name": "Sombra de la Mente",
          "desc": "Puedes lanzar Sugestión de Grupo sin gastar conjuro (1/descanso largo). También puedes usar Inspiración de Bardo en salvaciones de SAB."
        }
      ]
    }
  },
  "Brujo": {
    "Celestial": {
      "3": [
        {
          "name": "Luz Curativa",
          "desc": "Tienes un conjunto de d6 iguales a 1 + tu nivel de brujo. Como acción adicional, gasta dados para curar a una criatura a 60 pies (máx dados gastados = tu mod CAR). Se recuperan con un descanso largo."
        },
        {
          "name": "Truco Adicional",
          "desc": "Aprendes los trucos Luz y Sagrado Llama si aún no los conoces."
        }
      ],
      "6": [
        {
          "name": "Alma Radiante",
          "desc": "Resistencia al daño radiante. Cuando lanzas un conjuro que inflige daño radiante o de fuego, añades tu modificador de CAR a un dado de daño."
        }
      ],
      "10": [
        {
          "name": "Resiliencia Celestial",
          "desc": "Al terminar un descanso corto o largo, ganas PG temporales iguales a tu nivel de brujo + mod CAR. Las criaturas que elijas (hasta tu mod CAR) también ganan los mismos PG temporales."
        }
      ],
      "14": [
        {
          "name": "Venganza Abrasadora",
          "desc": "Al inicio de tu turno cuando tienes 0 PG pero no estás muerto, puedes volver a 1 PG. Criaturas a 30 pies reciben 2d8 daño radiante (Salvación CON para mitad). Hasta el final del turno tienes ventaja en ataques y otros tienen desventaja contra ti (1/descanso largo)."
        }
      ]
    },
    "el Archifey": {
      "3": [
        {
          "name": "Presencia de los Hados",
          "desc": "Acción adicional: hasta que termines un descanso corto, una vez por turno cuando dañas a una criatura puedes forzarla a tirar un dado de ventaja/desventaja adicional (tu elección) en su próxima tirada."
        },
        {
          "name": "Misticismo del Fey",
          "desc": "Puedes hablar, leer y escribir Silvano. Tu patrón te otorga dos idiomas adicionales."
        }
      ],
      "6": [
        {
          "name": "Pasos del Feywild",
          "desc": "Puedes teletransportarte hasta 60 pies a un espacio que puedas ver (1/descanso corto). Al nivel 14, puedes llevar a hasta 10 criaturas contigo."
        }
      ],
      "10": [
        {
          "name": "Beldad que Embriaga",
          "desc": "Eres inmune a ser encantado. Cuando otra criatura intenta encantarte, puedes usar tu reacción para intentar encantarla a ella."
        }
      ],
      "14": [
        {
          "name": "Presencia Sombría",
          "desc": "Puedes lanzar Dominar a Bestia, Dominar a Persona o Dominar a Monstruo una vez sin gastar espacio (1/descanso largo). El objetivo tiene desventaja en la salvación."
        }
      ]
    },
    "el Gran Antiguo": {
      "3": [
        {
          "name": "Mente Despierta",
          "desc": "Puedes telepáticamente comunicarte con cualquier criatura que puedas ver a 30 pies (si conoces al menos un idioma). No requiere acción."
        },
        {
          "name": "Conocimiento Prohibido",
          "desc": "Tu patrón te otorga una habilidad lingüística inusual: aprendes dos idiomas adicionales, incluyendo Primordial o Infracomún."
        }
      ],
      "6": [
        {
          "name": "Escudo Entrópico",
          "desc": "Cuando una criatura te ataca, puedes usar tu reacción para forzarla a relanzar con desventaja (1/descanso corto)."
        }
      ],
      "10": [
        {
          "name": "Mente Desdibujada",
          "desc": "Eres inmune a condiciones: asustado, encantado. Además, las criaturas que fracasan en salvaciones contra tus conjuros de encantamiento están también incapacitadas."
        }
      ],
      "14": [
        {
          "name": "Crear Mestizo",
          "desc": "Puedes lanzar Dominar a Monstruo sin gastar espacio (1/descanso largo). Si el objetivo falla, es dominado durante 24h y no recuerda el tiempo bajo tu control."
        }
      ]
    },
    "el Demonio": {
      "3": [
        {
          "name": "Visión Diabólica",
          "desc": "Puedes ver en la oscuridad mágica hasta 120 pies."
        },
        {
          "name": "Bendición Diabólica",
          "desc": "Cuando reduces a una criatura hostil a 0 PG, ganas PG temporales igual a tu modificador de CAR + nivel de brujo (mínimo 1)."
        }
      ],
      "6": [
        {
          "name": "Suerte Diabólica",
          "desc": "Cuando fallas una tirada de ataque o prueba de habilidad, puedes relanzar el dado (1/descanso corto). Debes usar el nuevo resultado."
        }
      ],
      "10": [
        {
          "name": "Armadura Infernal",
          "desc": "Cuando recibes daño, puedes usar tu reacción para ganar resistencia a ese daño (1/descanso corto). Excepto daño sagrado."
        }
      ],
      "14": [
        {
          "name": "Plagio del Alma",
          "desc": "Cuando matas a un humanoide, su alma queda atrapada en un contenedor especial. Puedes gastar el alma para rehacer cualquier tirada o para resucitar al humanoide como zombie bajo tu control."
        }
      ]
    },
    "el Genio": {
      "3": [
        {
          "name": "Tipo de Genio",
          "desc": "Elige un tipo de genio: Dao (tierra/piedra), Djinn (aire/relámpago), Efreet (fuego), Marid (agua/frío). Obtienes conjuros adicionales según el tipo."
        },
        {
          "name": "Vasija del Genio",
          "desc": "Tu patrón te da una vasija mágica. Puedes usar un descanso corto en su interior (caben hasta 4 criaturas). Funciona como un espacio extradimensional."
        }
      ],
      "6": [
        {
          "name": "Elemental Gift",
          "desc": "Ganas resistencia al daño de tu tipo de genio. Como acción adicional, puedes volar a tu velocidad durante 10 minutos (prof/descanso largo)."
        }
      ],
      "10": [
        {
          "name": "Santuario del Genio",
          "desc": "Puedes lanzar conjuros desde dentro de tu vasija. Las criaturas en tu vasija tienen ventaja en salvaciones."
        }
      ],
      "14": [
        {
          "name": "Invocación Limitada",
          "desc": "Como acción, puedes gastar 5 puntos de magia para invocar una copia de tu patrón genio (estadísticas del manual). Sirve a tus órdenes durante 1 hora (1/descanso largo)."
        }
      ]
    }
  },
  "Clérigo": {
    "Vida": {
      "3": [
        {
          "name": "Conjuros de Dominio",
          "desc": "Nv.1: Bendición, Curar Heridas. Nv.3: Restauración Menor, Plegaria de Curación. Nv.5: Curación Masiva, Revivir. Nv.7: Guardián de la Fe, Curación Masiva. Nv.9: Curación Masiva, Resurrección."
        },
        {
          "name": "Competencia con Armadura Pesada",
          "desc": "Ganas competencia con armaduras pesadas."
        },
        {
          "name": "Discípulo de la Vida",
          "desc": "Cuando lanzas un conjuro de curación, el objetivo recupera PG adicionales iguales a 2 + el nivel del conjuro."
        },
        {
          "name": "Canal Divino: Preservar la Vida",
          "desc": "Acción: distribuye PG de curación iguales a 5 × tu nivel de clérigo entre criaturas a 30 pies (máx. la mitad de su máximo por criatura)."
        }
      ],
      "6": [
        {
          "name": "Sanador Bienaventurado",
          "desc": "Al lanzar un conjuro de curación que no sea una curación de turno en otra criatura, también recuperas PG iguales a 1d6 + tu nivel de clérigo."
        }
      ],
      "8": [
        {
          "name": "Golpe Divino",
          "desc": "Una vez por turno, cuando golpeas con un ataque de arma, puedes canalizar energía divina para infligir 1d8 de daño radiante adicional (2d8 en nv.14)."
        }
      ],
      "17": [
        {
          "name": "Curación Suprema",
          "desc": "Cuando usarías dados de daño para restaurar PG, en su lugar usa el valor máximo de cada dado."
        }
      ]
    },
    "Luz": {
      "3": [
        {
          "name": "Conjuros de Dominio",
          "desc": "Nv.1: Fuego Feérico, Manos Ardientes. Nv.3: Esfera Flamígera, Visión Escurridiza. Nv.5: Luz del Día, Bola de Fuego. Nv.7: Guardián de la Fe, Muro de Fuego. Nv.9: Llama Relámpago, Visión Verdadera."
        },
        {
          "name": "Truco de Bono",
          "desc": "Aprendes el truco Luz."
        },
        {
          "name": "Destello Protegor",
          "desc": "Reacción: cuando una criatura a 30 pies es atacada, impones desventaja al atacante (antes del ataque). El objetivo no puede usar esta reacción hasta el final de tu siguiente turno."
        },
        {
          "name": "Canal Divino: Luz Radiante",
          "desc": "Acción: presentas tu símbolo sagrado y emites luz en 30 pies. Criaturas hostiles a 30 pies deben superar una salvación de CON (CD) o ser cegadas hasta el final de tu siguiente turno."
        }
      ],
      "6": [
        {
          "name": "Destello Mejorado",
          "desc": "Puedes usar Destello Protector para imponer desventaja también al atacante de criaturas aliadas invisibles."
        }
      ],
      "8": [
        {
          "name": "Golpe Divino",
          "desc": "Una vez por turno al golpear con un arma, infliging 1d8 de daño de fuego adicional (2d8 en nv.14)."
        }
      ],
      "17": [
        {
          "name": "Corona de Luz",
          "desc": "Acción: activa un aura durante 1 minuto. Emite luz brillante en 60 pies y tenue en 30 pies más. Criaturas hostiles dentro no pueden lanzar conjuros que incluyan componentes de fuego o luz."
        }
      ]
    },
    "Engaño": {
      "3": [
        {
          "name": "Conjuros de Dominio",
          "desc": "Nv.1: Encanto a Persona, Disfraz. Nv.3: Imagen Especular, Pasar sin Rastro. Nv.5: Parpadeo, Enviar Mensaje. Nv.7: Dimensión Puerta, Polimorfar. Nv.9: Dominar a Persona, Semejanza."
        },
        {
          "name": "Bendición del Embaucador",
          "desc": "Puedes usar el hechizo Disfraz sin gastar un espacio de hechizo (prof/descanso largo)."
        },
        {
          "name": "Canal Divino: Invocar Duplicado",
          "desc": "Acción: crea una copia ilusoria de ti mismo que dura 1 minuto. Puedes ver y oír a través de ella. Los ataques que la impacten la disipan."
        }
      ],
      "6": [
        {
          "name": "Canal Divino: Manto de las Sombras",
          "desc": "Acción: te vuelves invisible durante 1 minuto o hasta que lances un conjuro o ataques."
        }
      ],
      "8": [
        {
          "name": "Golpe Divino",
          "desc": "Una vez por turno al golpear con un arma, infliging 1d8 de daño de veneno adicional (2d8 en nv.14)."
        }
      ],
      "17": [
        {
          "name": "Semejanza Mejorada",
          "desc": "Puedes lanzar Semejanza a voluntad sin gastar espacio de hechizo."
        }
      ]
    },
    "Conocimiento": {
      "3": [
        {
          "name": "Conjuros de Dominio",
          "desc": "Nv.1: Comando, Identificar. Nv.3: Sugestión, Zona de la Verdad. Nv.5: Disipar Magia, Ver Visiones del Pasado. Nv.7: Confusión, Ojo Arcano. Nv.9: Leyenda Lore, Conjuro de Escudriñamiento."
        },
        {
          "name": "Bendiciones del Conocimiento",
          "desc": "Aprendes dos idiomas y ganas competencia en dos de las siguientes habilidades: Arcanos, Historia, Naturaleza, Religión. Tu competencia en ellas se dobla."
        },
        {
          "name": "Canal Divino: Conocimiento de las Edades",
          "desc": "Acción: ganas competencia en una habilidad o herramienta durante 10 minutos."
        }
      ],
      "6": [
        {
          "name": "Canal Divino: Leer Pensamientos",
          "desc": "Acción: lees la mente de una criatura que puedas ver a 60 pies durante 1 minuto. Salvación SAB o lees sus pensamientos superficiales. También puedes lanzar Sugestión contra ella (sin conjuro)."
        }
      ],
      "8": [
        {
          "name": "Golpe Empoderado",
          "desc": "Una vez por turno al golpear con un arma, infliging 1d8 de daño psíquico adicional (2d8 en nv.14)."
        }
      ],
      "17": [
        {
          "name": "Visiones del Pasado",
          "desc": "Puedes lanzar Ver Visiones del Pasado sin gastar conjuro (1/descanso largo)."
        }
      ]
    },
    "Naturaleza": {
      "3": [
        {
          "name": "Conjuros de Dominio",
          "desc": "Nv.1: Hablar con Animales, Trampa de Hechicero. Nv.3: Piel de Corteza, Pico de Espinas. Nv.5: Crecer Plantas, Muro de Viento. Nv.7: Dominar Bestia, Forma de Árbol. Nv.9: Comunión con Naturaleza, Plaga de Insectos."
        },
        {
          "name": "Acólito de la Naturaleza",
          "desc": "Aprendes un truco de druida. También ganas competencia en una habilidad (Atletismo, Naturaleza, Percepción o Supervivencia)."
        },
        {
          "name": "Competencia con Armadura Pesada",
          "desc": "Ganas competencia con armaduras pesadas."
        },
        {
          "name": "Canal Divino: Encanto de Animales y Plantas",
          "desc": "Acción: presentas tu símbolo y encantas animales y plantas a 30 pies. Salvación SAB o encantados durante 1 minuto (concentración)."
        }
      ],
      "6": [
        {
          "name": "Amortiguador de la Naturaleza",
          "desc": "Cuando recibes daño de ácido, frío, fuego, relámpago, o trueno, puedes usar tu reacción para ganar resistencia a ese daño."
        }
      ],
      "8": [
        {
          "name": "Golpe Divino",
          "desc": "Una vez por turno al golpear con un arma, infliging 1d8 de daño de frío, fuego o relámpago adicional (2d8 en nv.14)."
        }
      ],
      "17": [
        {
          "name": "Señor de la Naturaleza",
          "desc": "Los animales y las plantas no pueden atacarte a menos que sean forzados mágicamente. Cuando lanzas conjuros de encantamiento o encantamiento sobre animales o plantas, tienes ventaja en la tirada."
        }
      ]
    },
    "Tormenta": {
      "3": [
        {
          "name": "Conjuros de Dominio",
          "desc": "Nv.1: Niebla, Ráfaga de Trueno. Nv.3: Explosión de Ventisca, Golpe de Trueno. Nv.5: Llamar al Relámpago, Tormenta Helada. Nv.7: Tormenta de Hielo, Libertad de Movimiento. Nv.9: Maelstrom, Tormenta de Venganza."
        },
        {
          "name": "Competencia con Armadura Pesada",
          "desc": "Ganas competencia con armaduras pesadas."
        },
        {
          "name": "Furia de la Tormenta",
          "desc": "Cuando eres golpeado por una criatura a 5 pies, puedes usar tu reacción para causar 2d8 de daño de relámpago o trueno (salvación DES para mitad)."
        },
        {
          "name": "Canal Divino: Corazón de la Tormenta",
          "desc": "Acción: durante 1 minuto, cuando lanzas conjuros de relámpago o trueno, criaturas a 10 pies reciben 2d6 daño de relámpago o trueno."
        }
      ],
      "6": [
        {
          "name": "Ojos de la Tormenta",
          "desc": "Cuando lanzas Llamar al Relámpago, puedes ver a través de la nube de tormenta como si estuvieras allí."
        }
      ],
      "8": [
        {
          "name": "Golpe Divino",
          "desc": "Una vez por turno al golpear con un arma, infliging 1d8 de daño de trueno adicional (2d8 en nv.14)."
        }
      ],
      "17": [
        {
          "name": "Ojo de la Tormenta",
          "desc": "Tienes velocidad de vuelo igual a tu velocidad terrestre. Cuando eres dañado, puedes volar hasta tu velocidad sin provocar ataques de oportunidad (reacción)."
        }
      ]
    },
    "Guerra": {
      "3": [
        {
          "name": "Conjuros de Dominio",
          "desc": "Nv.1: Bendición Divina, Escudo de la Fe. Nv.3: Arma Espiritual, Zona de la Verdad. Nv.5: Conjuro de Cruzada, Haste. Nv.7: Guardián de la Fe, Libertad de Movimiento. Nv.9: Juicio Flamígero, Mantener Rango."
        },
        {
          "name": "Competencia con Armadura de Guerra",
          "desc": "Ganas competencia con armaduras pesadas y armas marciales."
        },
        {
          "name": "Guerrero de los Dioses",
          "desc": "Cuando haces una tirada de ataque, puedes usar tu reacción para ganar +10 a la tirada (prof/descanso largo)."
        },
        {
          "name": "Canal Divino: Golpe Guiado",
          "desc": "Cuando haces una tirada de ataque, puedes usar tu Canal Divino para ganar +10 a la tirada."
        }
      ],
      "6": [
        {
          "name": "Canal Divino: Bendición del Dios de la Guerra",
          "desc": "Reacción: cuando una criatura a 30 pies falla un ataque, concédele +10 a la tirada (puede cambiar el fallo en éxito)."
        }
      ],
      "8": [
        {
          "name": "Golpe Divino",
          "desc": "Una vez por turno al golpear con un arma, infliging 1d8 de daño adicional del tipo de tu deidad (2d8 en nv.14)."
        }
      ],
      "17": [
        {
          "name": "Ávatar de la Batalla",
          "desc": "Ganas resistencia al daño contundente, perforante y cortante de ataques no mágicos."
        }
      ]
    }
  },
  "Druida": {
    "Luna": {
      "3": [
        {
          "name": "Forma Silvestre de Combate",
          "desc": "Puedes usar Forma Silvestre como acción adicional. Puedes transformarte en animales CR 1 (nv.2), CR 2 (nv.4), CR 3 (nv.8) que no tengan movimiento de vuelo o nado (retirado en nv.4 y 8 respectivamente)."
        }
      ],
      "6": [
        {
          "name": "Formas Elementales",
          "desc": "Puedes gastar 2 usos de Forma Silvestre para transformarte en un elemental (aire, tierra, fuego, agua) según el Manual de Monstruos."
        }
      ],
      "10": [
        {
          "name": "Inmunidad Elemental",
          "desc": "Mientras estás en Forma Silvestre de elemental, eres inmune a veneno y enfermedad, y resistente a veneno."
        }
      ],
      "14": [
        {
          "name": "Hechicero de la Bestia",
          "desc": "Puedes lanzar conjuros druidas mientras estás en Forma Silvestre."
        }
      ]
    },
    "Tierra": {
      "3": [
        {
          "name": "Truco de Bono",
          "desc": "Aprendes el truco Guía de Druida."
        },
        {
          "name": "Recuperación Natural",
          "desc": "Tras un descanso corto recuperas espacios de conjuro gastados cuyo nivel total no exceda la mitad de tu nivel druida (redondeado arriba). Solo una vez por descanso largo."
        }
      ],
      "6": [
        {
          "name": "Paso por la Tierra",
          "desc": "Moverte por terreno difícil no mágico no cuesta movimiento extra. También puedes pasar a través de plantas no mágicas sin ser ralentizado ni dañado."
        }
      ],
      "10": [
        {
          "name": "Naturaleza del Guardián",
          "desc": "No puedes ser encantado ni asustado por elementales o feéricos, y eres inmune al veneno y a la enfermedad."
        }
      ],
      "14": [
        {
          "name": "Santuario de la Tierra",
          "desc": "Las criaturas de tipo fey, celestial, aberración, elemental o infernal que inicien su turno a 60 pies de ti deben superar una salvación de SAB o ser incapacitadas hasta el inicio de su siguiente turno."
        }
      ]
    },
    "Sueños": {
      "3": [
        {
          "name": "Balada del Feywild",
          "desc": "Cuando terminas un descanso corto, puedes distribuir PG de curación iguales a 1d8 + tu modificador de SAB entre criaturas a 30 pies (incluido tú)."
        },
        {
          "name": "Pasos Fey",
          "desc": "Puedes usar Forma Silvestre para teletransportarte hasta 60 pies a un espacio que puedas ver en lugar de transformarte."
        }
      ],
      "6": [
        {
          "name": "Escudo Etéreo",
          "desc": "Como reacción cuando eres dañado, ganas resistencia a ese daño. Puedes también hacer que una criatura que te atacó sea empujada hasta 10 pies."
        }
      ],
      "10": [
        {
          "name": "Viajero entre Mundos",
          "desc": "Puedes lanzar Sueño sin gastar conjuro. Mientras el objetivo duerme, puedes comunicarte telepáticamente con él."
        }
      ],
      "14": [
        {
          "name": "Tejedor de Sueños",
          "desc": "Eres inmune a condiciones encantado y asustado. Cuando fuerzas a criaturas a dormir con conjuros, el tiempo de sueño se duplica."
        }
      ]
    },
    "Pastor": {
      "3": [
        {
          "name": "Discurso de las Bestias y las Hojas",
          "desc": "Puedes lanzar Hablar con Animales y Hablar con Plantas sin gastar conjuro (prof/descanso largo)."
        },
        {
          "name": "Tótem Espiritual",
          "desc": "Acción adicional: evoca un espíritu protector en un espacio a 60 pies durante 1 minuto. Oso: aura de curación de 1d6+CAR a criaturas amigables. Halcón: bonificación de +5 a Percepción y ataques de oportunidad a criaturas marcadas. Unicornio: +profBonus a tiradas de curación."
        }
      ],
      "6": [
        {
          "name": "Guardián Mighty Summoner",
          "desc": "Los animales y elementales que invoques ganan PG adicionales iguales a 2× su CR, y sus ataques no mágicos se consideran mágicos."
        }
      ],
      "10": [
        {
          "name": "Guardián Guardián",
          "desc": "Puedes lanzar Contactar a Otro Plano sin gastar conjuro (1/descanso largo). El ser al que contactas es un espíritu de la naturaleza."
        }
      ],
      "14": [
        {
          "name": "Fidelidad Eterna",
          "desc": "Cuando un animal o elemental bajo tu control cae a 0 PG, puedes usar tu reacción para absorber su fuerza vital restante y ganar PG temporales iguales a su máximo de PG."
        }
      ]
    },
    "Esporas": {
      "3": [
        {
          "name": "Halo de Esporas",
          "desc": "Reacción: cuando una criatura a 10 pies se mueve, la rociás con esporas necróticas (1d4 daño, salvación CON). El daño escala con el nivel."
        },
        {
          "name": "Forma Silvestre de Esporas",
          "desc": "Al usar Forma Silvestre, en lugar de transformarte puedes colocar esporas en tus alrededores. Ganas PG temporales y tu Halo de Esporas hace daño adicional."
        }
      ],
      "6": [
        {
          "name": "Fungal Infestation",
          "desc": "Cuando un bestia o humanoide a 10 pies muere, puedes animarlo como zombie durante 1 hora (acción adicional). Máximo de zombies = tu modificador de SAB."
        }
      ],
      "10": [
        {
          "name": "Spreading Spores",
          "desc": "Puedes dividir tu Halo de Esporas en nubes a 30 pies. Las nubes duran 1 minuto y pueden moverse como acción adicional."
        }
      ],
      "14": [
        {
          "name": "Fungal Body",
          "desc": "Eres inmune a veneno, miedo y aturdimiento. Los golpes críticos no cuentan como críticos contra ti."
        }
      ]
    },
    "Mar": {
      "3": [
        {
          "name": "Furia del Mar",
          "desc": "Acción adicional: generas un aura de agua durante 10 minutos (concentración). Cuando lanzas un conjuro de nivel 1+, un géiser explota a 15 pies de ti: 2d6 daño frío o trueno (Salvación CON para mitad) y empuja 15 pies."
        },
        {
          "name": "Truco Adicional",
          "desc": "Aprendes el truco Toque de Escarcha si aún no lo conoces."
        }
      ],
      "6": [
        {
          "name": "Afinidad Acuática",
          "desc": "Ganas velocidad de nado = tu velocidad terrestre, y puedes respirar bajo el agua. Resistencia al daño de frío."
        }
      ],
      "10": [
        {
          "name": "Tormenta Oceánica",
          "desc": "Cuando lanzas un conjuro de relámpago o trueno mientras tu Furia del Mar está activa, el géiser también aplica Velocidad reducida a la mitad hasta el inicio de tu siguiente turno al objetivo."
        }
      ],
      "14": [
        {
          "name": "Don Oceánico",
          "desc": "Puedes lanzar Control del Agua, Caminar sobre el Agua, o Crear o Destruir Agua sin gastar conjuro (SAB veces/descanso largo). Cuando lanzas Controlar el Agua así, no requiere concentración."
        }
      ]
    },
    "Estrellas": {
      "3": [
        {
          "name": "Mapa Estelar",
          "desc": "Creas o encuentras un mapa estelar. Siempre tienes preparados Luz Guía y Dardo Guía. Puedes lanzar Dardo Guía sin gastar conjuro (prof/descanso largo)."
        },
        {
          "name": "Forma Estelar",
          "desc": "Al usar Forma Silvestre en lugar de transformarte, tomas una forma estelar. Elige: Arquero (ataque de Dardo Guía como acción adicional), Cáliz (curar al lanzar conjuro de concentración: 1d8+SAB a criatura a 30 pies), o Dragón (velocidad de vuelo 20 pies + ventaja en salvaciones CON para mantener concentración)."
        }
      ],
      "6": [
        {
          "name": "Presagio Cósmico",
          "desc": "Al terminar un descanso largo, tiras 1d6. Par = Bueno: como reacción añades 1d6 a una tirada de ataque, salvación o prueba de habilidad de criatura visible. Impar = Malo: como reacción restas 1d6 de una tirada de criatura visible. Cada efecto se usa prof veces/descanso largo."
        }
      ],
      "10": [
        {
          "name": "Constelaciones Titilantes",
          "desc": "Las opciones de tu Forma Estelar mejoran: Arquero inflige 1d8+SAB extra una vez por turno; Cáliz también restaura un espacio gastado de nivel 1-3 (1/Forma); Dragón la velocidad de vuelo aumenta a 40 pies."
        }
      ],
      "14": [
        {
          "name": "Cuerpo de Estrellas",
          "desc": "En tu Forma Estelar, te vuelves translúcido. Cuando una criatura te golpea, puedes usar tu reacción para reducir el daño a la mitad e infligir 1d8 de daño radiante al atacante."
        }
      ]
    }
  },
  "Explorador": {
    "Cazador": {
      "3": [
        {
          "name": "Presa del Cazador",
          "desc": "Elige una de tres opciones: Matador de Colosos (1d8 adicional una vez por turno contra objetivo con menos de máx PG), Asesino de Gigantes (ataque adicional como reacción cuando un grande o mayor te ataca), o Destripador de Hordas (ataque adicional contra criatura diferente cuando matas a una)."
        }
      ],
      "7": [
        {
          "name": "Defensas Tácticas",
          "desc": "Elige una de dos opciones: Defensa de Escape (atacantes tienen desventaja en ataques de oportunidad) o Vigilancia Múltiple (no puedes ser sorprendido)."
        }
      ],
      "11": [
        {
          "name": "Multiataques Superiores",
          "desc": "Elige una de dos opciones: Descarga (lanzas flechas a todas las criaturas en un área) o Torbellino de Cuchillos (ataque contra todas las criaturas a 5 pies)."
        }
      ],
      "15": [
        {
          "name": "Defensa Superior",
          "desc": "Elige una de dos opciones: Evasión (daño a la mitad en salvaciones DES que superas) o Postura de Acero de la Voluntad (eres inmune a encantado y asustado)."
        }
      ]
    },
    "Maestro de Bestias": {
      "3": [
        {
          "name": "Compañero de Bestia",
          "desc": "Eliges a un beast companion de CR 1/4 o menor. Comparte tu bonificador de proficiency. Puede actuar con tu acción adicional. Si muere, puedes obtener otro tras un ritual de 8 horas."
        },
        {
          "name": "Entrenamiento Excepcional",
          "desc": "En tu turno puedes ordenar a tu compañero que tome la acción Ayudar en vez de atacar."
        }
      ],
      "7": [
        {
          "name": "Extraordinario Instinto",
          "desc": "Tu compañero puede reaccionar para protegerte, imponiendo desventaja en ataques contra ti."
        }
      ],
      "11": [
        {
          "name": "Bestial Furor",
          "desc": "Tu compañero puede hacer dos ataques cuando se lo ordenas, en lugar de uno."
        }
      ],
      "15": [
        {
          "name": "Compartir Conjuros",
          "desc": "Cuando lanzas un conjuro con objetivo \"Tú\", también afecta a tu compañero si está a 30 pies."
        }
      ]
    },
    "Acechador de las Sombras": {
      "3": [
        {
          "name": "Emboscador Temido",
          "desc": "+4 a iniciativa. En el primer turno de combate, recibes un ataque adicional. Si actúas antes del objetivo, ese ataque inflige 1d8 de daño adicional."
        },
        {
          "name": "Visión Umbral",
          "desc": "Ganas visión en la oscuridad de 60 pies (o extiende la existente 60 pies). Eres invisible para cualquier criatura que dependa de visión en la oscuridad para verte en oscuridad total."
        }
      ],
      "7": [
        {
          "name": "Mente de Hierro",
          "desc": "Ganas competencia en salvaciones de SAB. Si ya la tienes, obtienes competencia en INT o CAR (tu elección)."
        }
      ],
      "11": [
        {
          "name": "Ráfaga del Acechador",
          "desc": "Cuando fallas un ataque de arma, puedes lanzar otro ataque de inmediato con la misma arma contra el mismo objetivo (sin acción ni reacción)."
        }
      ],
      "15": [
        {
          "name": "Esquiva de Sombras",
          "desc": "Reacción cuando una criatura visible te ataca: impones desventaja en esa tirada de ataque."
        }
      ]
    },
    "Viajero Feérico": {
      "3": [
        {
          "name": "Golpes Temibles",
          "desc": "Una vez por turno cuando golpeas con un arma, infliging 1d4 de daño psíquico adicional (1d6 en nv.11)."
        },
        {
          "name": "Glamour de Otro Mundo",
          "desc": "Añades tu mod de SAB a cualquier prueba de CAR. Ganas competencia en Engaño, Persuasión o Actuación (tu elección)."
        }
      ],
      "7": [
        {
          "name": "Giro Fascinador",
          "desc": "Reacción: cuando una criatura a 30 pies supera una salvación contra encantado o asustado, puedes redirigir ese efecto a otra criatura a 30 pies (misma CD)."
        }
      ],
      "11": [
        {
          "name": "Refuerzos Feéricos",
          "desc": "Aprendes Invocar Fey. Puedes lanzarlo una vez sin gastar conjuro (1/descanso largo). Mientras está activo, puedes cambiar la emoción del fey a feliz o triste como acción adicional."
        }
      ],
      "15": [
        {
          "name": "Vagabundo Brumoso",
          "desc": "Puedes lanzar Paso Brumoso sin gastar conjuro (SAB veces/descanso largo). Al usarlo puedes llevar a una criatura voluntaria contigo."
        }
      ]
    },
    "Acechador del Horizonte": {
      "3": [
        {
          "name": "Magia del Acechador del Horizonte",
          "desc": "Conjuros adicionales: Detectar Portal (nv.3), Portal del Ancho Mundo (nv.5), Haste (nv.9), Banishment (nv.13), Teleportation Circle (nv.17)."
        },
        {
          "name": "Defensa Multidimensional",
          "desc": "Añades tu modificador de SAB a tu CA mientras no vistas armadura pesada."
        },
        {
          "name": "Ataque de Primer Turno",
          "desc": "En el primer turno de combate, ganas un ataque adicional. Si también actúas primero, el ataque inflige 1d8 de daño adicional."
        }
      ],
      "7": [
        {
          "name": "Caminante de Portales",
          "desc": "Eres inmune a los efectos de Banishment. También puedes ir y venir de otros planos fácilmente."
        }
      ],
      "11": [
        {
          "name": "Cazador de Planar",
          "desc": "Cuando golpeas a una criatura de otro plano, infliging 2d10 adicionales de daño del tipo de tu elección."
        }
      ],
      "15": [
        {
          "name": "Visión de Alcance Lejano",
          "desc": "No puedes ser sorprendido y ganas vista ciega de 30 pies."
        }
      ]
    }
  },
  "Guerrero": {
    "Campeón": {
      "3": [
        {
          "name": "Crítico Mejorado",
          "desc": "Obtienes un golpe crítico con un 19 o un 20 en la tirada de ataque."
        }
      ],
      "7": [
        {
          "name": "Atleta Remarcable",
          "desc": "Puedes añadir la mitad de tu bonificador de competencia a pruebas de FUE, DES y CON que no usen competencia. Tu distancia de salto largo se extiende 1 pie por punto de FUE."
        }
      ],
      "10": [
        {
          "name": "Estilo de Combate Adicional",
          "desc": "Aprendes un estilo de combate adicional."
        }
      ],
      "15": [
        {
          "name": "Crítico Superior",
          "desc": "Obtienes un golpe crítico con un 18, 19 o 20 en la tirada de ataque."
        }
      ],
      "18": [
        {
          "name": "Superviviente",
          "desc": "Al inicio de tu turno, si tienes entre 1 y la mitad de tu máximo de PG, recuperas PG iguales a 5 + tu modificador de CON."
        }
      ]
    },
    "Maestro de Batalla": {
      "3": [
        {
          "name": "Superioridad de Combate",
          "desc": "Aprendes 3 maniobras de las disponibles y ganas 4 Dados de Superioridad (d8). Se recuperan con un descanso corto o largo. CD de salvación = 8 + profBonus + FUE o DES."
        },
        {
          "name": "Talento de Aprendiz",
          "desc": "Ganas competencia con una herramienta de artesano a tu elección."
        },
        {
          "name": "Conocer tu Enemigo",
          "desc": "Si observas a una criatura durante 1 minuto fuera de combate, el DM te dirá si es superior, inferior o igual a ti en dos características: FUE, DES, CON, CA, bonificador de ataque, PG totales o niveles de clase."
        }
      ],
      "7": [
        {
          "name": "Superioridad Mejorada",
          "desc": "Aprendes 2 maniobras adicionales y tus Dados de Superioridad se convierten en d10 (d12 en nv.18). Ganas 2 dados adicionales."
        }
      ],
      "10": [
        {
          "name": "Implacable",
          "desc": "Cuando usas la acción Atacar y fallas todos los ataques, puedes relanzar uno de los ataques."
        }
      ],
      "15": [
        {
          "name": "Superioridad de Combate Experta",
          "desc": "Aprendes 2 maniobras más y ganas 2 dados adicionales."
        }
      ],
      "18": [
        {
          "name": "Maestría Táctica Incomparable",
          "desc": "Tus dados de Superioridad se convierten en d12. Al inicio de cada combate recuperas 1 dado de Superioridad."
        }
      ]
    },
    "Caballero Mágico": {
      "3": [
        {
          "name": "Magia de Arma de Guerra",
          "desc": "Aprendes dos trucos (uno de evocación o abjuración requerido) y conjuros. Puedes usar un arma como foco de conjuro. Cuando usas tu acción para lanzar un conjuro, puedes hacer un ataque de arma como acción adicional."
        },
        {
          "name": "Ligar Arma",
          "desc": "Puedes ligar dos armas mágicamente a través de un ritual de 1 hora. Un arma ligada llega a tu mano al instante, y no puede ser desarmada."
        }
      ],
      "7": [
        {
          "name": "Defensa de Guerra",
          "desc": "Puedes lanzar conjuros de protección con tiempo de lanzamiento de reacción cuando eres atacado."
        }
      ],
      "10": [
        {
          "name": "Cargar el Conjuro",
          "desc": "Cuando usas tu acción para lanzar un conjuro de nv.1 o superior, puedes hacer dos ataques como acción adicional en lugar de uno."
        }
      ],
      "15": [
        {
          "name": "Defensa Arcana",
          "desc": "Tu armadura arcana gana las mismas ventajas que la armadura mágica que llevas, incluyendo propiedades que normalmente requieren attunemant."
        }
      ],
      "18": [
        {
          "name": "Carga de Conjuro Mejorada",
          "desc": "Cuando uses Carga de Conjuro y lances un conjuro de nv.5 o menos que tenga tiempo de lanzamiento de 1 acción, el conjuro no ocupa espacio de conjuro."
        }
      ]
    }
  },
  "Hechicero": {
    "Linaje Dracónico": {
      "3": [
        {
          "name": "Ancestro Dracónico",
          "desc": "Elige un tipo de dragón. Ganas conocimiento del idioma dracónico. El tipo determina el daño de algunas características: Azul/Bronce=Relámpago, Negro/Cobre=Ácido, Blanco/Plata=Frío, Rojo/Dorado=Fuego, Verde/Veneno=Veneno."
        },
        {
          "name": "Resistencia Dracónica",
          "desc": "Ganas PG adicionales iguales a tu nivel. Tu CA es 13+mod DES si no vistes armadura."
        }
      ],
      "6": [
        {
          "name": "Afinidad Elemental",
          "desc": "Al lanzar un conjuro de tu tipo de daño dracónico, añades tu modificador de CAR al daño. Puedes gastar 1 punto de Sorcery para ganar resistencia a ese tipo de daño durante 1 hora."
        }
      ],
      "14": [
        {
          "name": "Alas Dracónicas",
          "desc": "Puedes usar tu acción adicional para crear alas de dragón. Ganas velocidad de vuelo igual a tu velocidad. Desaparecen si usas armadura."
        }
      ],
      "18": [
        {
          "name": "Presencia Dracónica",
          "desc": "Puedes gastar 5 puntos de Sorcery para emanar un aura de 60 pies que asusta o encanta a criaturas durante 1 minuto (concentración). Salvación CAR al inicio de su turno."
        }
      ]
    },
    "Magia Salvaje": {
      "3": [
        {
          "name": "Oleada de Magia Salvaje",
          "desc": "El DM puede pedirte tirar en la tabla de oleadas mágicas cuando lanzas un hechizo de nv.1 o superior. Con un 1 en d20, se produce la oleada de magia salvaje."
        },
        {
          "name": "Ventaja Tortuosa",
          "desc": "Cuando usas la característica Oleada de Magia Salvaje, puedes relanzar el d20 (1/descanso largo)."
        }
      ],
      "6": [
        {
          "name": "Canalizar el Caos",
          "desc": "Cuando lanzas Bend Luck o usas la tabla de oleada de magia salvaje, puedes dar ventaja o desventaja a la tirada que influyes."
        }
      ],
      "14": [
        {
          "name": "Magia de Control",
          "desc": "Cuando lanzas un conjuro que provoca una salvación, puedes gastar 1 punto de Sorcery para imponer desventaja en la primera salvación de una criatura."
        }
      ],
      "18": [
        {
          "name": "Torbellino de Caos",
          "desc": "Puedes gastar 1 punto de Sorcery para lanzar un hechizo en la tabla de magia salvaje sin tirar (el DM elige el efecto)."
        }
      ]
    },
    "Alma de Tormenta": {
      "3": [
        {
          "name": "Alma de Tormenta",
          "desc": "Ganas resistencia al daño de relámpago. Al lanzar un conjuro de relámpago, puedes imponer desventaja a la primera tirada de ataque del objetivo."
        },
        {
          "name": "Corazón de Viento",
          "desc": "Puedes usar tu acción para crear una ráfaga de viento en un cono de 15 pies. Empuja criaturas 10 pies o les impide acercarse."
        }
      ],
      "6": [
        {
          "name": "Guía de la Tormenta",
          "desc": "Como reacción cuando llueve, puedes desviar el movimiento de lluvia y viento a 20 pies. También puedes gastar 1 punto de Sorcery para volar hasta tu velocidad."
        }
      ],
      "14": [
        {
          "name": "Ojo de la Tormenta",
          "desc": "Eres inmune al daño de relámpago. Al inicio de tu turno, criaturas a 10 pies sufren 2d6 de daño de relámpago."
        }
      ],
      "18": [
        {
          "name": "Dominio de la Tormenta",
          "desc": "Puedes gastar 6 puntos de Sorcery para lanzar la Tormenta de Venganza sin concentración (1/descanso largo)."
        }
      ]
    },
    "Mente Aberrante": {
      "3": [
        {
          "name": "Habla Telepática",
          "desc": "Puedes comunicarte telepáticamente con cualquier criatura visible a 30 pies que conozcas al menos un idioma. La comunicación es bidireccional si la criatura lo permite."
        },
        {
          "name": "Resistencia Psíquica",
          "desc": "Resistencia al daño psíquico. Ventaja en salvaciones contra condiciones encantado y asustado."
        }
      ],
      "6": [
        {
          "name": "Hechicería Psiónica",
          "desc": "Al lanzar conjuros de tu lista de Mente Aberrante, puedes gastar 2 puntos de hechicería para prescindir de los componentes verbales y somáticos."
        }
      ],
      "14": [
        {
          "name": "Revelación Corporal",
          "desc": "Como acción, gasta 1-4 puntos de hechicería para obtener durante 10 min: velocidad de nado + respirar bajo el agua (1 pt), velocidad de vuelo (2 pts), vista ciega 30 pies (3 pts), o movimiento de fase a través de objetos (4 pts)."
        }
      ],
      "18": [
        {
          "name": "Implosión Distorsionante",
          "desc": "Como acción, teletranspórtate hasta 120 pies. Criaturas a 30 pies de tu posición original hacen salvación de CON (CD de conjuro) o sufren 3d10 daño de fuerza y son atraídas 30 pies hacia donde estabas (1/descanso largo)."
        }
      ]
    },
    "Alma Relojera": {
      "3": [
        {
          "name": "Restaurar el Equilibrio",
          "desc": "Reacción: cuando una criatura visible a 60 pies va a tirar con ventaja o desventaja, la cancelas (prof/descanso largo)."
        },
        {
          "name": "Sintonía Mecánica",
          "desc": "Puedes hablar con constructos como si compartieran tu idioma."
        }
      ],
      "6": [
        {
          "name": "Bastión del Orden",
          "desc": "Como acción, gasta 1-5 puntos de hechicería para conceder PG temporales a una criatura visible = 5 × puntos gastados. Los PG temporales duran hasta tu próximo descanso largo."
        }
      ],
      "14": [
        {
          "name": "Trance del Orden",
          "desc": "Puedes entrar en un estado de orden durante 1 minuto (1/descanso largo). Mientras dura: ventaja en tiradas de ataque, eres inmune a encantado y asustado, y no puedes ser sorprendido."
        }
      ],
      "18": [
        {
          "name": "Caballería Relojera",
          "desc": "Invocas espíritus de orden para restaurar hasta 100 PG divididos entre criaturas a 30 pies, reparar objetos mágicos dañados del área, y terminar cualquier hechizo de nivel 6 o inferior activo en el área (1/descanso largo)."
        }
      ]
    }
  },
  "Mago": {
    "Abjuración": {
      "3": [
        {
          "name": "Estudiante de Abjuración",
          "desc": "Al copiar conjuros de abjuración en tu libro de conjuros, el tiempo se reduce a la mitad y el coste en oro también."
        },
        {
          "name": "Escudo Arcano",
          "desc": "Cuando lanzas un conjuro de abjuración de nv.1 o mayor, ganas PG temporales iguales al doble del nivel del conjuro + tu modificador de INT."
        }
      ],
      "6": [
        {
          "name": "Contrahechizo Proyectado",
          "desc": "Cuando una criatura que puedas ver a 60 pies lanza un conjuro, puedes usar tu reacción para gastar un espacio de conjuro y lanzar Contrahechizo."
        }
      ],
      "10": [
        {
          "name": "Defensa Mejorada",
          "desc": "Tu Escudo Arcano puede absorber hasta 5× tu nivel de mago en daño antes de desaparecer."
        }
      ],
      "14": [
        {
          "name": "Maestría de Abjuración",
          "desc": "Puedes lanzar Disipar Magia sin gastar conjuro y sus efectos no pueden ser contrarrestados (1/descanso largo)."
        }
      ]
    },
    "Evocación": {
      "3": [
        {
          "name": "Estudiante de Evocación",
          "desc": "Al copiar conjuros de evocación en tu libro, el tiempo se reduce a la mitad y el coste en oro también."
        },
        {
          "name": "Esculpir Conjuros",
          "desc": "Cuando lanzas un conjuro de evocación con área, puedes proteger a criaturas amigables; superan automáticamente las salvaciones y no reciben daño (o la mitad si el daño base es la mitad en éxito)."
        }
      ],
      "6": [
        {
          "name": "Estrago Malicioso",
          "desc": "Cuando lanzas un conjuro de evocación que requiere una tirada de ataque, puedes gastar 1 punto de mago para ignorar resistencias al daño."
        }
      ],
      "10": [
        {
          "name": "Conjuro Empoderado",
          "desc": "Puedes añadir tu modificador de INT al daño de un conjuro de evocación (una vez por conjuro)."
        }
      ],
      "14": [
        {
          "name": "Explosión de Conjuro",
          "desc": "Cuando lanzas un conjuro de evocación de nv.1 o mayor que causa daño, puedes rehacer cualquier cantidad de dados de daño y usar el resultado más alto."
        }
      ]
    },
    "Ilusión": {
      "3": [
        {
          "name": "Estudiante de Ilusión",
          "desc": "Al copiar conjuros de ilusión en tu libro, el tiempo se reduce a la mitad y el coste en oro también."
        },
        {
          "name": "Ilusión Menor Mejorada",
          "desc": "Puedes crear tanto sonido como imagen con el truco Ilusión Menor. El sonido puede ser tan alto como una persona gritando."
        }
      ],
      "6": [
        {
          "name": "Ilusiones Maleables",
          "desc": "Cuando lanzas un conjuro de ilusión con concentración, puedes usar tu acción para alterar su apariencia."
        }
      ],
      "10": [
        {
          "name": "Duplicado Ilusorio",
          "desc": "Cuando eres atacado, puedes usar tu reacción para crear un duplicado ilusorio. El ataque falla (1/descanso corto o largo)."
        }
      ],
      "14": [
        {
          "name": "Realidad Ilusoria",
          "desc": "Cuando lanzas un conjuro de ilusión de nv.1 o mayor, puedes hacer que un objeto inanimado de la ilusión sea real durante 1 minuto."
        }
      ]
    },
    "Transmutación": {
      "3": [
        {
          "name": "Estudiante de Transmutación",
          "desc": "Al copiar conjuros de transmutación en tu libro, el tiempo se reduce a la mitad y el coste en oro también."
        },
        {
          "name": "Transmutación Menor",
          "desc": "Puedes alterar físicamente un objeto no mágico de tamaño diminuto o menor. El cambio dura 1 hora."
        }
      ],
      "6": [
        {
          "name": "Piedra Transmutadora",
          "desc": "Creas una piedra mágica que otorga un beneficio al portador: visión en la oscuridad, velocidad +10, resistencia a un tipo de daño, o ventaja en CON."
        }
      ],
      "10": [
        {
          "name": "Conformador",
          "desc": "Puedes transformar a una criatura voluntaria en una bestia de CR 1 o menor durante 1 hora (como Polimorfar)."
        }
      ],
      "14": [
        {
          "name": "Maestro Transmisor",
          "desc": "Puedes convertir un cubo de material no mágico (hasta 5 pies de lado) en otro material en 10 minutos."
        }
      ]
    },
    "Nigromancia": {
      "3": [
        {
          "name": "Estudiante de Nigromancia",
          "desc": "Al copiar conjuros de nigromancia en tu libro, el tiempo se reduce a la mitad y el coste en oro también."
        },
        {
          "name": "Cosecha Macabra",
          "desc": "Cuando usas un conjuro para matar a una criatura, ganas PG iguales al máximo de sus DG (si tiene al menos 1 DG). Solo una vez por turno."
        }
      ],
      "6": [
        {
          "name": "Muertos Vivientes No Muertos",
          "desc": "Los muertos vivientes que controles ganan beneficios adicionales: +2 CA, daño adicional igual a tu bonificador de proficiency, y son inmunes al encantamiento."
        }
      ],
      "10": [
        {
          "name": "Inquisidor de los Muertos",
          "desc": "Puedes lanzar Hablar con los Muertos y Detectar el Mal y el Bien sin gastar conjuro (1/descanso largo)."
        }
      ],
      "14": [
        {
          "name": "Comandante de los Muertos",
          "desc": "Puedes lanzar Animar Muertos sin gastar conjuro (1/descanso largo). Las criaturas animadas no requieren que las controles activamente."
        }
      ]
    },
    "Adivinación": {
      "3": [
        {
          "name": "Estudiante de Adivinación",
          "desc": "Al copiar conjuros de adivinación en tu libro, el tiempo se reduce a la mitad y el coste en oro también."
        },
        {
          "name": "Presagio",
          "desc": "Tras un descanso largo, tiras 2d20 y registras los resultados. Puedes sustituir cualquier tirada de ataque, salvación o prueba de habilidad (tuya o de una criatura visible) por uno de estos resultados."
        }
      ],
      "6": [
        {
          "name": "Adivinador Experto",
          "desc": "Lanzar conjuros de adivinación no consume tu acción de bonus; los lanzas como acción regular sin perder concentración en otro conjuro."
        }
      ],
      "10": [
        {
          "name": "Tercer Ojo",
          "desc": "Puedes usar una acción para ganar uno de estos beneficios durante 1 hora: ver en la oscuridad (60 pies), percibir el plano etéreo (60 pies), leer cualquier idioma, o percepción mágica."
        }
      ],
      "14": [
        {
          "name": "Gran Presagio",
          "desc": "Presagio genera 3 dados en lugar de 2."
        }
      ]
    },
    "Encantamiento": {
      "3": [
        {
          "name": "Estudiante de Encantamiento",
          "desc": "Al copiar conjuros de encantamiento en tu libro, el tiempo se reduce a la mitad y el coste en oro también."
        },
        {
          "name": "Encantador Hipnótico",
          "desc": "Cuando lanzas un conjuro de encantamiento en una criatura que ha fallado su salvación, puedes mover a las criaturas encantadas hasta 30 pies en la dirección que elijas."
        }
      ],
      "6": [
        {
          "name": "Defensa Intuitiva",
          "desc": "Cuando una criatura a 30 pies hace una tirada de ataque, puedes usar tu reacción para hacer que el ataque falle (1/descanso corto o largo)."
        }
      ],
      "10": [
        {
          "name": "Voluntad Dividida",
          "desc": "Puedes mantener concentración en dos conjuros de encantamiento a la vez."
        }
      ],
      "14": [
        {
          "name": "Encantamiento Alterado",
          "desc": "Cuando una criatura tiene éxito en su salvación contra tus conjuros de encantamiento, puedes hacer que sufra el efecto de cualquier forma."
        }
      ]
    },
    "Invocación": {
      "3": [
        {
          "name": "Estudiante de Invocación",
          "desc": "Al copiar conjuros de invocación en tu libro, el tiempo se reduce a la mitad y el coste en oro también."
        },
        {
          "name": "Invocación Experta",
          "desc": "Tus conjuros de invocación no pueden ser disipados por Disipar Magia en los primeros 60 pies de lanzamiento."
        }
      ],
      "6": [
        {
          "name": "Invocación Benévola",
          "desc": "Las criaturas que invocas o creas ganan PG temporales iguales a tu nivel de mago."
        }
      ],
      "10": [
        {
          "name": "Enfoque de Invocación",
          "desc": "Puedes concentrarte en dos conjuros de invocación a la vez."
        }
      ],
      "14": [
        {
          "name": "Defensa de Invocación",
          "desc": "Cuando eres dañado, puedes usar tu reacción para teletransportarte hasta 60 pies a un espacio libre (1/descanso corto)."
        }
      ]
    }
  },
  "Monje": {
    "Puño Abierto": {
      "3": [
        {
          "name": "Técnica de Mano Abierta",
          "desc": "Cuando golpeas a una criatura con un Ataque de Maelstrom, puedes imponer uno de los siguientes efectos: salvación DES o derribado, salvación FUE o empujado 15 pies, o no puede usar reacciones hasta tu siguiente turno."
        }
      ],
      "6": [
        {
          "name": "Curación del Cuerpo",
          "desc": "Acción: te curas de PG iguales a 1d6 + tu modificador de SAB (no puede usarse en combate si tienes 0 PG)."
        }
      ],
      "11": [
        {
          "name": "Tranquilidad",
          "desc": "Puedes ingresar a un estado meditativo especial al final de tu descanso largo. Ganas el efecto del conjuro Santuario hasta el inicio de tu siguiente turno (CD = tu CD de ki)."
        }
      ],
      "17": [
        {
          "name": "Temblar las Palmas",
          "desc": "Tocas a una criatura y creates vibraciones devastadoras. La criatura sufre 10d10 de daño radiante. Si la criatura tiene 0 PG, muere (no aplica a muertos vivientes o constructs)."
        }
      ]
    },
    "Sombra": {
      "3": [
        {
          "name": "Artes de las Sombras",
          "desc": "Puedes gastar 2 puntos de ki para lanzar Oscuridad, Silencio o Pasar sin Rastro. Puedes ver a través de la oscuridad creada por este rasgo."
        },
        {
          "name": "Paso de la Sombra",
          "desc": "Puedes teletransportarte de una área en penumbra a otra a 60 pies (acción adicional)."
        }
      ],
      "6": [
        {
          "name": "Capa de Sombras",
          "desc": "Puedes usar ki para volverte invisible mientras estás en penumbra o oscuridad (acción adicional)."
        }
      ],
      "11": [
        {
          "name": "Manto de Sombras",
          "desc": "Puedes lanzar Invisibilidad sin gastar ki (1/descanso largo)."
        }
      ],
      "17": [
        {
          "name": "Cuerpo del Vacío",
          "desc": "Puedes gastar 3 puntos de ki para ser invisible, inmune a veneno y enfermedad, y resistente a todo el daño excepto fuerza y psíquico durante 1 minuto."
        }
      ]
    },
    "Cuatro Elementos": {
      "3": [
        {
          "name": "Discípulo de los Elementos",
          "desc": "Aprendes disciplinas elementales mágicas que te permiten lanzar conjuros gastando ki. Aprendes 2 disciplinas a elegir (Caminar en el Fuego, Viento del Puño, Surco de la Tierra, Golpe del Agua, etc.)."
        },
        {
          "name": "Lanzar Conjuros Elementales",
          "desc": "Las disciplinas elementales cuestan ki equivalente al nivel del conjuro. Cada nueva disciplina se aprende en nv.6, 11 y 17."
        }
      ],
      "6": [
        {
          "name": "Disciplinas Elementales Adicionales",
          "desc": "Aprendes una disciplina elemental adicional y puedes reemplazar una que ya conozcas."
        }
      ],
      "11": [
        {
          "name": "Disciplinas Elementales Superiores",
          "desc": "Aprendes una disciplina elemental adicional, incluyendo las de nivel 11 disponibles."
        }
      ],
      "17": [
        {
          "name": "Dominio de los Cuatro Elementos",
          "desc": "Aprendes una disciplina elemental definitiva: Oleada Elemental, que lanza Elemental Swarm."
        }
      ]
    }
  },
  "Paladín": {
    "Devoción": {
      "3": [
        {
          "name": "Conjuros de Devoción",
          "desc": "Nv.3: Protección del Mal y el Bien, Santuario. Nv.5: Restauración Menor, Zona de la Verdad. Nv.9: Faro de la Esperanza, Disipar Magia. Nv.13: Guardián de la Fe, Libertad de Movimiento. Nv.17: Comunión, Llama Relámpago."
        },
        {
          "name": "Canal Divino: Arma Sagrada",
          "desc": "Acción: infundes arma con energía divina durante 1 minuto. Tiradas de ataque usan tu modificador de CAR. Emite luz brillante en 20 pies."
        },
        {
          "name": "Canal Divino: Reprender al Malvado",
          "desc": "Acción: criaturas malvadas a 30 pies deben superar salvación SAB o ser paralizadas durante 1 minuto."
        }
      ],
      "7": [
        {
          "name": "Aura de Devoción",
          "desc": "Tú y aliados a 10 pies sois inmunes a ser encantados (30 pies en nv.18)."
        }
      ],
      "15": [
        {
          "name": "Pureza de Espíritu",
          "desc": "Siempre estás bajo el efecto de Protección del Mal y el Bien."
        }
      ],
      "20": [
        {
          "name": "Avatar de la Devoción",
          "desc": "Por 1 hora: +10 a Sabiduría. Emites aura de 30 pies que otorga resistencia al daño necrórtico a aliados."
        }
      ]
    },
    "Antiguos": {
      "3": [
        {
          "name": "Conjuros de los Antiguos",
          "desc": "Nv.3: Trampa Enredante, Hablar con Animales. Nv.5: Luz de Luna, Piel de Corteza. Nv.9: Crecer Plantas, Muro de Viento. Nv.13: Hielo de Tormenta, Forma Gigante de la Tierra. Nv.17: Comunión con la Naturaleza, Tormenta de Venganza."
        },
        {
          "name": "Canal Divino: Luz Guía",
          "desc": "Acción: presentas tu símbolo sagrado y los fiends y muertos vivientes a 30 pies tienen desventaja en tiradas de ataque durante 1 minuto."
        },
        {
          "name": "Canal Divino: Consagrar la Naturaleza",
          "desc": "Acción: encanta animales y plantas a 30 pies (Salvación SAB o encantados 1 minuto)."
        }
      ],
      "7": [
        {
          "name": "Aura del Guardián",
          "desc": "Tú y aliados a 10 pies tenéis resistencia al daño de conjuros (30 pies en nv.18)."
        }
      ],
      "15": [
        {
          "name": "Resistencia Inmemorial",
          "desc": "Eres resistente al daño de conjuros."
        }
      ],
      "20": [
        {
          "name": "Señor del Bosque Antiguo",
          "desc": "Por 1 hora: +10 FUE, resistencia al daño contundente/perforante/cortante, mágico o no; las criaturas encantadas por ti no pueden ser dañadas por tus aliados."
        }
      ]
    },
    "Venganza": {
      "3": [
        {
          "name": "Conjuros de Venganza",
          "desc": "Nv.3: Toque del Sepulcro, Maldición. Nv.5: Sujetar a Persona, Misery. Nv.9: Bestow Curse, Protección del Veneno. Nv.13: Banishment, Dimension Door. Nv.17: Hold Monster, Scrying."
        },
        {
          "name": "Canal Divino: Abjurar Enemigo",
          "desc": "Acción: una criatura a 60 pies es fascinada durante 1 minuto o hasta que reciba daño (Salvación SAB para resistir)."
        },
        {
          "name": "Canal Divino: Juramento de Enemigo",
          "desc": "Bonus: eliges una criatura visible. Tienes ventaja en ataques contra esa criatura durante 1 minuto."
        }
      ],
      "7": [
        {
          "name": "Aura de Valor Implacable",
          "desc": "Tú y aliados a 10 pies sois inmunes al miedo (30 pies en nv.18)."
        }
      ],
      "15": [
        {
          "name": "Alma Implacable",
          "desc": "Si fallas una tirada de salvación, puedes relanzar y usar el nuevo resultado (1/descanso largo)."
        }
      ],
      "20": [
        {
          "name": "Ángel Vengador",
          "desc": "Por 1 hora: velocidad de vuelo de 60 pies; si el enemigo falla una salvación de SAB, es aterrorizado de ti durante 1 minuto."
        }
      ]
    },
    "Corona": {
      "3": [
        {
          "name": "Conjuros de la Corona",
          "desc": "Nv.3: Comando, Compulsión. Nv.5: Aura de Vitalidad, Zona de la Verdad. Nv.9: Aura de Vida, Aura de Pureza. Nv.13: Banishment, Guardián de la Fe. Nv.17: Círculo de Poder, Conjuro de Comunión."
        },
        {
          "name": "Canal Divino: Consagrar Arma",
          "desc": "Acción: un arma a 5 pies se vuelve sagrada. Criaturas en la aura del arma deben superar una salvación SAB o quedar paralizadas 1 turno."
        },
        {
          "name": "Canal Divino: Guía Divina",
          "desc": "Acción: guías a las criaturas aliadas hacia ti. Criaturas a 60 pies pueden moverse hasta 30 pies hacia ti (sin provocar ataques de oportunidad)."
        }
      ],
      "7": [
        {
          "name": "Aura de Custodia",
          "desc": "Cuando una criatura a 10 pies (30 pies en nv.18) cae a 0 PG, puedes usar tu reacción para moverla hasta 30 pies y que quede en pie."
        }
      ],
      "15": [
        {
          "name": "Exaltación del Nimbo",
          "desc": "Cuando eres reducido a 0 PG, explotas con luz sagrada. Criaturas hostiles a 5 pies reciben daño radiante = 5× tu bonificador de competencia."
        }
      ],
      "20": [
        {
          "name": "Soberana Presencia",
          "desc": "Por 1 hora: tienes aura de 30 pies. Criaturas hostiles que entren deben superar una salvación SAB o quedar paralizadas 1 minuto."
        }
      ]
    }
  },
  "Pícaro": {
    "Ladrón": {
      "3": [
        {
          "name": "Manos Rápidas",
          "desc": "Puedes usar la acción adicional Acción Hábil para hacer una prueba de Juego de Manos, usar herramientas de ladrón, o usar/tomar un objeto."
        },
        {
          "name": "Subir Edificios",
          "desc": "Tu velocidad de escalada se dobla y puedes escalar superficies difíciles, incluso colgarte del techo."
        }
      ],
      "9": [
        {
          "name": "Reflejos Supremos",
          "desc": "Puedes usar la acción Esquivar como acción adicional."
        }
      ],
      "13": [
        {
          "name": "Usar Objeto Mágico",
          "desc": "Puedes ignorar los requisitos de raza, clase y nivel de alineamiento de los objetos mágicos."
        }
      ],
      "17": [
        {
          "name": "Ladrón de los Cielos",
          "desc": "Puedes usar una capa de vuelo o alas de levitación. Como acción adicional, puedes realizar un vuelo de 10 pies sin provocar ataques de oportunidad."
        }
      ]
    },
    "Asesino": {
      "3": [
        {
          "name": "Profesionalidad",
          "desc": "Ganas competencia con el kit de disfraz y el kit de veneno."
        },
        {
          "name": "Matanza",
          "desc": "Tienes ventaja en tiradas de ataque contra criaturas que no hayan actuado aún. Golpes críticos contra sorprendidos son automáticos."
        }
      ],
      "9": [
        {
          "name": "Impostor",
          "desc": "Puedes imitar el habla y el comportamiento de una persona con una prueba de Engaño (CD 15) y tener información sobre ella."
        }
      ],
      "13": [
        {
          "name": "Infiltrador",
          "desc": "Como acción, puedes crear o adoptar una identidad falsa completa (documentos, conocidos, historia). Las pruebas para detectarla tienen desventaja."
        }
      ],
      "17": [
        {
          "name": "Golpe de la Muerte",
          "desc": "Cuando atacas a una criatura sorprendida, debe superar una salvación de CON (CD = 8+prof+DES) o muere instantáneamente (no afecta a constructs o muertos vivientes)."
        }
      ]
    },
    "Embaucador Arcano": {
      "3": [
        {
          "name": "Magia de Embaucador",
          "desc": "Aprendes tres trucos (incluyendo Mano Traviesa) y tres conjuros de mago de escuela de encantamiento o ilusión. Usas INT para lanzarlos."
        },
        {
          "name": "Mano Traviesa Arcana",
          "desc": "Cuando lanzas Mano Traviesa, puedes ordenar a la mano espectral a recoger un objeto, lanzar trampas, o desactivar mecanismos mágicos."
        }
      ],
      "9": [
        {
          "name": "Robar los Hechizos del Mago",
          "desc": "Cuando observas a un lanzador de conjuros lanzar un hechizo de nv.1 a 3, puedes usar tu reacción para aprender ese conjuro durante 8 horas."
        }
      ],
      "13": [
        {
          "name": "Magia Versátil",
          "desc": "Puedes usar Ataque Furtivo con conjuros de encantamiento o ilusión que requieran tirada de ataque."
        }
      ],
      "17": [
        {
          "name": "Ladrón de Hechizos",
          "desc": "Puedes robar permanentemente un conjuro que observes lanzar. El objetivo pierde el conjuro de su lista durante 8 horas; tú lo puedes lanzar una vez."
        }
      ]
    }
  }
};

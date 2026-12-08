// Conjuros otorgados automáticamente por subclase (reglas D&D 5e 2024: desbloqueo desde Nivel 3)
// Estructura: SUBCLASS_SPELLS[className][subclassName][characterLevel] = [spellName, ...]

export const SUBCLASS_SPELLS = {
  "Artificiero": {
    "Alquimista": {
      "3": [
        "Palabra sanadora",
        "Heridas infligidas"
      ],
      "5": [
        "Esfera flamígera",
        "Rayo ácido de Melf"
      ],
      "9": [
        "Forma gaseosa",
        "Palabra sanadora masiva"
      ],
      "13": [
        "Marchitar",
        "Custodia contra la muerte"
      ],
      "17": [
        "Nube mortal",
        "Revivir a los muertos"
      ]
    },
    "Artillero": {
      "3": [
        "Escudo",
        "Golpe trueno"
      ],
      "5": [
        "Rayo abrasador",
        "Estallar"
      ],
      "9": [
        "Bola de fuego",
        "Pared de viento"
      ],
      "13": [
        "Tormenta de hielo",
        "Muro de fuego"
      ],
      "17": [
        "Pared de fuerza"
      ]
    },
    "Armero": {
      "3": [
        "Golpe trueno"
      ],
      "5": [
        "Imagen reflejada",
        "Estallar"
      ],
      "9": [
        "Pauta hipnótica",
        "Rayo relámpago"
      ],
      "13": [
        "Escudo de fuego",
        "Invisibilidad mayor"
      ],
      "17": [
        "Pared de fuerza"
      ]
    },
    "Herrero de Batalla": {
      "3": [
        "Heroísmo",
        "Escudo"
      ],
      "5": [
        "Golpe de marcación",
        "Vínculo protector"
      ],
      "9": [
        "Aura de vitalidad",
        "Conjurar barrera"
      ],
      "13": [
        "Aura de pureza",
        "Escudo de fuego"
      ],
      "17": [
        "Golpe de destierro",
        "Curar heridas en masa"
      ]
    }
  },
  "Brujo": {
    "Celestial": {
      "3": [
        "Curar heridas",
        "Rayo orientador",
        "Esfera flamígera",
        "Restablecimiento menor"
      ],
      "5": [
        "Luz del día",
        "Revivir"
      ],
      "7": [
        "Guardian de la fe",
        "Muro de fuego"
      ],
      "9": [
        "Rayo de llamas",
        "Curar heridas en masa"
      ]
    },
    "el Archifey": {
      "3": [
        "Fuego feérico",
        "Dormir",
        "Calmar emociones",
        "Fuerza fantasmal"
      ],
      "5": [
        "Parpadeo",
        "Crecimiento vegetal"
      ],
      "7": [
        "Dominar bestia",
        "Invisibilidad mayor"
      ],
      "9": [
        "Dominar persona"
      ]
    },
    "el Gran Antiguo": {
      "3": [
        "Susurros disonantes",
        "Risa espantosa de Tasha",
        "Detectar pensamientos",
        "Fuerza fantasmal"
      ],
      "5": [
        "Clarividencia",
        "Recado"
      ],
      "7": [
        "Dominar bestia",
        "Tentáculos negros de Evard"
      ],
      "9": [
        "Dominar persona",
        "Telequinesis"
      ]
    },
    "el Demonio": {
      "3": [
        "Manos ardientes",
        "Comando",
        "Ceguera/Sordera",
        "Rayo abrasador"
      ],
      "5": [
        "Bola de fuego",
        "Nube apestosa"
      ],
      "7": [
        "Escudo de fuego",
        "Muro de fuego"
      ],
      "9": [
        "Rayo de llamas"
      ]
    },
    "el Genio": {
      "3": [
        "Detectar magia",
        "Identificar",
        "Crear comida y agua",
        "Restablecimiento menor"
      ],
      "5": [
        "Polimorfar",
        "Libertad de movimiento"
      ],
      "7": [
        "Comunión",
        "Creación"
      ],
      "9": [
        "Deseo"
      ]
    }
  },
  "Clérigo": {
    "Vida": {
      "3": [
        "Bendición",
        "Curar heridas",
        "Restablecimiento menor",
        "Oración de sanación"
      ],
      "5": [
        "Palabra sanadora masiva",
        "Revivir"
      ],
      "7": [
        "Aura de vida",
        "Custodia contra la muerte"
      ],
      "9": [
        "Restablecimiento mayor",
        "Curar heridas en masa"
      ]
    },
    "Luz": {
      "3": [
        "Fuego feérico",
        "Manos ardientes",
        "Rayo abrasador",
        "Esfera flamígera"
      ],
      "5": [
        "Luz del día",
        "Bola de fuego"
      ],
      "7": [
        "Guardian de la fe",
        "Muro de fuego"
      ],
      "9": [
        "Rayo de llamas",
        "Escudriñamiento"
      ]
    },
    "Engaño": {
      "3": [
        "Hechizar persona",
        "Disfrazarse",
        "Imagen reflejada",
        "Pasar sin dejar rastro"
      ],
      "5": [
        "Parpadeo",
        "Disipar magia"
      ],
      "7": [
        "Puerta dimensional",
        "Polimorfar"
      ],
      "9": [
        "Dominar persona",
        "Modificar recuerdo"
      ]
    },
    "Conocimiento": {
      "3": [
        "Comando",
        "Identificar",
        "Augurio",
        "Sugestión"
      ],
      "5": [
        "Indetectabilidad",
        "Hablar con los muertos"
      ],
      "7": [
        "Ojo arcano",
        "Confusión"
      ],
      "9": [
        "Conocimiento de leyendas",
        "Escudriñamiento"
      ]
    },
    "Naturaleza": {
      "3": [
        "Hablar con los animales",
        "Corteza",
        "Crecimiento de espinas"
      ],
      "5": [
        "Crecimiento vegetal",
        "Pared de viento"
      ],
      "7": [
        "Dominar bestia"
      ],
      "9": [
        "Plaga de insectos",
        "Paso arbóreo"
      ]
    },
    "Tormenta": {
      "3": [
        "Nube brumosa",
        "Golpe trueno",
        "Ráfaga de viento",
        "Estallar"
      ],
      "5": [
        "Llamar al relámpago",
        "Tormenta de granizo"
      ],
      "7": [
        "Controlar el agua",
        "Tormenta de hielo"
      ],
      "9": [
        "Ola destructiva",
        "Plaga de insectos"
      ]
    },
    "Guerra": {
      "3": [
        "Favor divino",
        "Escudo de la fe",
        "Arma mágica",
        "Arma espiritual"
      ],
      "5": [
        "Manto del cruzado",
        "Espíritu protector"
      ],
      "7": [
        "Libertad de movimiento",
        "Piel de piedra"
      ],
      "9": [
        "Rayo de llamas",
        "Inmovilizar monstruo"
      ]
    }
  },
  "Druida": {
    "Tierra": {
      "3": [
        "Nube brumosa",
        "Tormenta de espinas",
        "Crecimiento vegetal",
        "Pared de viento"
      ],
      "5": [
        "Conjurar animales"
      ],
      "7": [
        "Dominar bestia"
      ],
      "9": [
        "Comunión con la naturaleza",
        "Paso arbóreo"
      ]
    },
    "Esporas": {
      "3": [
        "Ceguera/Sordera",
        "Reposo suave"
      ],
      "5": [
        "Animar muertos",
        "Forma gaseosa"
      ],
      "7": [
        "Marchitar",
        "Confusión"
      ],
      "9": [
        "Nube mortal",
        "Contagio"
      ]
    }
  },
  "Explorador": {
    "Acechador de las Sombras": {
      "3": [
        "Disfrazarse"
      ],
      "5": [
        "Truco de cuerda"
      ],
      "9": [
        "Miedo"
      ],
      "13": [
        "Invisibilidad mayor"
      ],
      "17": [
        "Similitud"
      ]
    },
    "Viajero Feérico": {
      "3": [
        "Hechizar persona"
      ],
      "5": [
        "Paso brumoso"
      ],
      "9": [
        "Disipar magia"
      ],
      "13": [
        "Puerta dimensional"
      ],
      "17": [
        "Doble engañoso"
      ]
    },
    "Acechador del Horizonte": {
      "3": [
        "Protección contra el mal y el bien"
      ],
      "5": [
        "Paso brumoso"
      ],
      "9": [
        "Aceleración",
        "Protección contra la energía"
      ],
      "13": [
        "Destierro",
        "Custodia contra la muerte"
      ],
      "17": [
        "Inmovilizar monstruo",
        "Desplazamiento de plano"
      ]
    }
  },
  "Hechicero": {
    "Linaje Dracónico": {
      "3": [
        "Orbe cromático",
        "Absorver elementos",
        "Aliento de dragon",
        "Alterar el propio aspecto"
      ],
      "5": [
        "Miedo",
        "Volar"
      ],
      "7": [
        "Ojo arcano",
        "Hechizar mounstruo"
      ],
      "9": [
        "Conocimiento de leyendas",
        "Invocar espíritu dracónico"
      ]
    },
    "Magia Salvaje": {},
    "Alma de Tormenta": {
      "3": [
        "Nube brumosa",
        "Golpe trueno",
        "Nube de dagas",
        "Ráfaga de viento"
      ],
      "5": [
        "Llamar al relámpago",
        "Volar"
      ],
      "7": [
        "Tormenta de hielo",
        "Controlar el agua"
      ],
      "9": [
        "Voragine",
        "Invocar elemental"
      ]
    },
    "Mente Aberrante": {
      "3": [
        "Brazos de Hadar",
        "Susurros disonantes",
        "Calmar emociones",
        "Detectar pensamientos"
      ],
      "5": [
        "Hambre de Hadar",
        "Recado"
      ],
      "7": [
        "Tentáculos negros de Evard",
        "Invocar aberración"
      ],
      "9": [
        "Telequinesis",
        "Vínculo telepático de Rary"
      ]
    },
    "Alma Relojera": {
      "3": [
        "Alarma",
        "Protección contra el mal y el bien",
        "Ayuda",
        "Restablecimiento menor"
      ],
      "5": [
        "Disipar magia",
        "Protección contra la energía"
      ],
      "7": [
        "Libertad de movimiento",
        "Invocar automata"
      ],
      "9": [
        "Restablecimiento mayor",
        "Pared de fuerza"
      ]
    }
  },
  "Paladín": {
    "Devoción": {
      "3": [
        "Protección contra el mal y el bien",
        "Santuario"
      ],
      "5": [
        "Restablecimiento menor",
        "Zona de verdad"
      ],
      "9": [
        "Farol de esperanza",
        "Disipar magia"
      ],
      "13": [
        "Libertad de movimiento",
        "Guardian de la fe"
      ],
      "17": [
        "Comunión",
        "Rayo de llamas"
      ]
    },
    "Antiguos": {
      "3": [
        "Golpe enredante",
        "Hablar con los animales"
      ],
      "5": [
        "Rayo de luna",
        "Paso brumoso"
      ],
      "9": [
        "Crecimiento vegetal",
        "Protección contra la energía"
      ],
      "13": [
        "Tormenta de hielo",
        "Piel de piedra"
      ],
      "17": [
        "Comunión con la naturaleza",
        "Paso arbóreo"
      ]
    },
    "Venganza": {
      "3": [
        "Perdición",
        "Marca del cazador"
      ],
      "5": [
        "Inmovilizar persona",
        "Paso brumoso"
      ],
      "9": [
        "Aceleración",
        "Protección contra la energía"
      ],
      "13": [
        "Destierro",
        "Puerta dimensional"
      ],
      "17": [
        "Inmovilizar monstruo",
        "Escudriñamiento"
      ]
    },
    "Corona": {
      "3": [
        "Duelo obligado",
        "Vínculo protector"
      ],
      "5": [
        "Ayuda",
        "Zona de verdad"
      ],
      "9": [
        "Aura de vitalidad",
        "Espíritu protector"
      ],
      "13": [
        "Aura de vida",
        "Custodia contra la muerte"
      ],
      "17": [
        "Comunión",
        "Inmovilizar monstruo"
      ]
    }
  }
};

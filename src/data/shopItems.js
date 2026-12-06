// Precios estándar del PHB de D&D 5e
// basePrice en cobre (cp). 1 po = 100 cp, 1 pp = 10 cp, 1 pc = 1 cp

export const SHOP_ITEMS = [
  // ── Armas simples CaC ──
  { name: 'Garrote',            category: 'Armas Simples',     basePrice: 10,    unit: 'pc', desc: 'Daño: 1d4 contundente. Ligera.' },
  { name: 'Daga',               category: 'Armas Simples',     basePrice: 200,   unit: 'pc', desc: 'Daño: 1d4 perforante. Sutileza, ligera, arrojadiza (20/60).' },
  { name: 'Hoz',                category: 'Armas Simples',     basePrice: 100,   unit: 'pc', desc: 'Daño: 1d4 cortante. Ligera.' },
  { name: 'Jabalina',           category: 'Armas Simples',     basePrice: 50,    unit: 'pc', desc: 'Daño: 1d6 perforante. Arrojadiza (30/120).' },
  { name: 'Maza ligera',        category: 'Armas Simples',     basePrice: 200,   unit: 'pc', desc: 'Daño: 1d4 contundente. Ligera, arrojadiza (20/60).' },
  { name: 'Maza',               category: 'Armas Simples',     basePrice: 500,   unit: 'pc', desc: 'Daño: 1d6 contundente.' },
  { name: 'Bastón',             category: 'Armas Simples',     basePrice: 20,    unit: 'pc', desc: 'Daño: 1d6 contundente. Versátil (1d8).' },
  { name: 'Lanza',              category: 'Armas Simples',     basePrice: 100,   unit: 'pc', desc: 'Daño: 1d6 perforante. Arrojadiza (20/60), versátil (1d8).' },
  // ── Armas simples a distancia ──
  { name: 'Ballesta ligera',    category: 'Armas Simples',     basePrice: 2500,  unit: 'pc', desc: 'Daño: 1d8 perforante. Munición (80/320), carga, a dos manos.' },
  { name: 'Arco corto',         category: 'Armas Simples',     basePrice: 2500,  unit: 'pc', desc: 'Daño: 1d6 perforante. Munición (80/320), a dos manos.' },
  { name: 'Honda',              category: 'Armas Simples',     basePrice: 1,     unit: 'pc', desc: 'Daño: 1d4 contundente. Munición (30/120).' },
  // ── Armas marciales CaC ──
  { name: 'Hacha de batalla',   category: 'Armas Marciales',   basePrice: 1000,  unit: 'pc', desc: 'Daño: 1d8 cortante. Versátil (1d10).' },
  { name: 'Espada larga',       category: 'Armas Marciales',   basePrice: 1500,  unit: 'pc', desc: 'Daño: 1d8 cortante. Versátil (1d10).' },
  { name: 'Espadón',            category: 'Armas Marciales',   basePrice: 5000,  unit: 'pc', desc: 'Daño: 2d6 cortante. Pesada, a dos manos.' },
  { name: 'Estoque',            category: 'Armas Marciales',   basePrice: 2500,  unit: 'pc', desc: 'Daño: 1d8 perforante. Sutileza.' },
  { name: 'Mazo de guerra',     category: 'Armas Marciales',   basePrice: 1500,  unit: 'pc', desc: 'Daño: 1d8 contundente. Versátil (1d10).' },
  { name: 'Mandoble',           category: 'Armas Marciales',   basePrice: 5000,  unit: 'pc', desc: 'Daño: 2d6 cortante. Pesada, a dos manos.' },
  { name: 'Alabarda',           category: 'Armas Marciales',   basePrice: 2000,  unit: 'pc', desc: 'Daño: 1d10 cortante. Pesada, alcance, a dos manos.' },
  { name: 'Lanza de guerra',    category: 'Armas Marciales',   basePrice: 500,   unit: 'pc', desc: 'Daño: 1d12 perforante. Alcance, pesada.' },
  { name: 'Tridente',           category: 'Armas Marciales',   basePrice: 500,   unit: 'pc', desc: 'Daño: 1d6 perforante. Arrojadiza (20/60), versátil (1d8).' },
  // ── Armas marciales a distancia ──
  { name: 'Ballesta de mano',   category: 'Armas Marciales',   basePrice: 7500,  unit: 'pc', desc: 'Daño: 1d6 perforante. Munición (30/120), carga, ligera.' },
  { name: 'Ballesta pesada',    category: 'Armas Marciales',   basePrice: 5000,  unit: 'pc', desc: 'Daño: 1d10 perforante. Munición (100/400), carga, pesada, a dos manos.' },
  { name: 'Arco largo',         category: 'Armas Marciales',   basePrice: 5000,  unit: 'pc', desc: 'Daño: 1d8 perforante. Munición (150/600), pesada, a dos manos.' },
  // ── Armaduras ligeras ──
  { name: 'Armadura de cuero',  category: 'Armadura',          basePrice: 1000,  unit: 'pc', desc: 'CA: 11 + mod DES. Ligera.' },
  { name: 'Armadura acolchada', category: 'Armadura',          basePrice: 500,   unit: 'pc', desc: 'CA: 11 + mod DES. Ligera. Desventaja en Sigilo.' },
  { name: 'Armadura de cuero tachonado', category: 'Armadura', basePrice: 4500,  unit: 'pc', desc: 'CA: 12 + mod DES. Ligera.' },
  // ── Armaduras medias ──
  { name: 'Cota de malla',      category: 'Armadura',          basePrice: 5000,  unit: 'pc', desc: 'CA: 14 + mod DES (máx +2). Media.' },
  { name: 'Brigantina',         category: 'Armadura',          basePrice: 2000,  unit: 'pc', desc: 'CA: 13 + mod DES (máx +2). Media.' },
  { name: 'Armadura de placas parciales', category: 'Armadura', basePrice: 75000, unit: 'pc', desc: 'CA: 15 + mod DES (máx +2). Media.' },
  // ── Armaduras pesadas ──
  { name: 'Cota de anillas',    category: 'Armadura',          basePrice: 3000,  unit: 'pc', desc: 'CA: 14. Pesada. Desventaja en Sigilo.' },
  { name: 'Cota de escamas',    category: 'Armadura',          basePrice: 5000,  unit: 'pc', desc: 'CA: 14. Pesada. Desventaja en Sigilo.' },
  { name: 'Armadura de bandas', category: 'Armadura',          basePrice: 20000, unit: 'pc', desc: 'CA: 16. Pesada. Desventaja en Sigilo.' },
  { name: 'Armadura de placas', category: 'Armadura',          basePrice: 150000,'unit': 'pc', desc: 'CA: 18. Pesada. Desventaja en Sigilo. Requiere competencia.' },
  // ── Escudos ──
  { name: 'Escudo',             category: 'Armadura',          basePrice: 1000,  unit: 'pc', desc: '+2 CA. Requiere una mano libre.' },
  // ── Equipo de aventurero ──
  { name: 'Mochila',            category: 'Equipo',            basePrice: 200,   unit: 'pc', desc: 'Capacidad: 30 libras.' },
  { name: 'Raciones (1 día)',   category: 'Equipo',            basePrice: 50,    unit: 'pc', desc: 'Comida y agua para un día de viaje.' },
  { name: 'Antorcha',           category: 'Equipo',            basePrice: 1,     unit: 'pc', desc: 'Ilumina 20 pies durante 1 hora.' },
  { name: 'Cuerda (50 pies)',   category: 'Equipo',            basePrice: 100,   unit: 'pc', desc: 'Cuerda de cáñamo. CA: 10, PG: 2.' },
  { name: 'Cuerda de seda (50 pies)', category: 'Equipo',      basePrice: 1000,  unit: 'pc', desc: 'Más ligera y resistente que la de cáñamo.' },
  { name: 'Ganzúas',            category: 'Equipo',            basePrice: 100,   unit: 'pc', desc: 'Herramientas de ladrón.' },
  { name: 'Botella de tinta',   category: 'Equipo',            basePrice: 1000,  unit: 'pc', desc: '1 onza de tinta.' },
  { name: 'Pluma',              category: 'Equipo',            basePrice: 2,     unit: 'pc', desc: 'Pluma para escribir.' },
  { name: 'Pergamino (hoja)',   category: 'Equipo',            basePrice: 10,    unit: 'pc', desc: 'Una hoja de pergamino.' },
  { name: 'Libro en blanco',    category: 'Equipo',            basePrice: 2500,  unit: 'pc', desc: '100 páginas de pergamino.' },
  { name: 'Palanca',            category: 'Equipo',            basePrice: 200,   unit: 'pc', desc: '+2 tiradas de FUE para apalancar.' },
  { name: 'Linterna de capucha', category: 'Equipo',           basePrice: 500,   unit: 'pc', desc: 'Ilumina 30 pies (15 penumbra) durante 6 horas (aceite).' },
  { name: 'Aceite (frasco)',    category: 'Equipo',            basePrice: 10,    unit: 'pc', desc: 'Combustible para linterna o arma incendiaria.' },
  { name: 'Botella de vidrio',  category: 'Equipo',            basePrice: 200,   unit: 'pc', desc: 'Contenedor de vidrio.' },
  { name: 'Cubo',               category: 'Equipo',            basePrice: 5,     unit: 'pc', desc: 'Cubo de hierro o madera.' },
  { name: 'Tienda de campaña',  category: 'Equipo',            basePrice: 200,   unit: 'pc', desc: 'Abrigo simple para 2 personas.' },
  { name: 'Saco de dormir',     category: 'Equipo',            basePrice: 100,   unit: 'pc', desc: 'Para descansar en exteriores.' },
  { name: 'Instrumento musical', category: 'Equipo',           basePrice: 15000, unit: 'pc', desc: 'Laúd, flauta, tambor u otro instrumento estándar.' },
  { name: 'Cristal de foco arcano', category: 'Equipo',        basePrice: 1000,  unit: 'pc', desc: 'Foco para lanzamiento de conjuros arcanos.' },
  { name: 'Símbolo sagrado',    category: 'Equipo',            basePrice: 500,   unit: 'pc', desc: 'Foco para lanzamiento de conjuros divinos.' },
  { name: 'Druidico (rama/tótem)', category: 'Equipo',         basePrice: 100,   unit: 'pc', desc: 'Foco para lanzamiento de conjuros de druida.' },
  // ── Pociones ──
  { name: 'Poción de curación', category: 'Pociones',          basePrice: 5000,  unit: 'pc', desc: 'Recupera 2d4+2 PG.' },
  { name: 'Poción de curación mayor', category: 'Pociones',    basePrice: 50000, unit: 'pc', desc: 'Recupera 4d4+4 PG.' },
  { name: 'Antídoto',           category: 'Pociones',          basePrice: 5000,  unit: 'pc', desc: 'Ventaja en salvaciones contra veneno durante 1 hora.' },
  // ── Herramientas ──
  { name: 'Herramientas de ladrón', category: 'Herramientas',  basePrice: 2500,  unit: 'pc', desc: 'Para abrir cerraduras y desactivar trampas.' },
  { name: 'Kit de herborista',  category: 'Herramientas',      basePrice: 500,   unit: 'pc', desc: 'Crear pociones con hierbas medicinales.' },
  { name: 'Kit de venenos',     category: 'Herramientas',      basePrice: 5000,  unit: 'pc', desc: 'Recolectar y aplicar venenos.' },
  { name: 'Herramientas de navegante', category: 'Herramientas', basePrice: 2500, unit: 'pc', desc: 'Cartas náuticas y brújula para navegar.' },
  // ── Munición estándar ──
  { name: 'Flechas (20)',              category: 'Munición',   basePrice: 100,  unit: 'pc', desc: 'Munición para arco corto y largo. PHB estándar.' },
  { name: 'Virotes de ballesta (20)',  category: 'Munición',   basePrice: 100,  unit: 'pc', desc: 'Munición para ballesta ligera, pesada o de mano.' },
  { name: 'Balas de honda (20)',       category: 'Munición',   basePrice: 4,    unit: 'pc', desc: 'Munición para honda. Piedras o balas de plomo.' },
  // ── Munición plateada ──
  { name: 'Flechas plateadas (5)',     category: 'Munición',   basePrice: 2500, unit: 'pc', desc: 'Punta recubierta de plata. Supera resistencias de no-muertos y licántropos.' },
  { name: 'Virotes plateados (5)',     category: 'Munición',   basePrice: 2500, unit: 'pc', desc: 'Punta recubierta de plata. Supera resistencias de no-muertos y licántropos.' },
  // ── Munición alquímica ──
  { name: 'Flecha de fuego (1)',       category: 'Munición',   basePrice: 300,  unit: 'pc', desc: 'Vial alquímico atado a la flecha. Al impactar: +1d4 daño de fuego.' },
  { name: 'Flecha de ácido (1)',       category: 'Munición',   basePrice: 300,  unit: 'pc', desc: 'Vial de ácido atado a la flecha. Al impactar: +1d4 daño de ácido.' },
  { name: 'Flecha de veneno (1)',      category: 'Munición',   basePrice: 300,  unit: 'pc', desc: 'Punta envenenada. Al impactar: DC 13 CON o el objetivo queda envenenado 1 minuto.' },
  // ── Munición mágica ──
  { name: 'Flecha +1 (1)',             category: 'Munición',   basePrice: 2000, unit: 'pc', desc: 'Flecha mágica. +1 a la tirada de ataque y al daño.' },
  { name: 'Flecha +2 (1)',             category: 'Munición',   basePrice: 5000, unit: 'pc', desc: 'Flecha mágica potente. +2 a la tirada de ataque y al daño.' },
  { name: 'Virote +1 (1)',             category: 'Munición',   basePrice: 2000, unit: 'pc', desc: 'Virote mágico. +1 a la tirada de ataque y al daño.' },
  { name: 'Virote +2 (1)',             category: 'Munición',   basePrice: 5000, unit: 'pc', desc: 'Virote mágico potente. +2 a la tirada de ataque y al daño.' },
  // ── Aceites alquímicos ──
  { name: 'Aceite de fuego (1 uso)',   category: 'Aceites',    basePrice: 300,  unit: 'pc', desc: 'Acción adicional para aplicar. El arma inflige +1d4 daño de fuego durante 1 minuto.' },
  { name: 'Aceite de ácido (1 uso)',   category: 'Aceites',    basePrice: 300,  unit: 'pc', desc: 'Acción adicional para aplicar. El arma inflige +1d4 daño de ácido durante 1 minuto.' },
  { name: 'Aceite de veneno (1 uso)',  category: 'Aceites',    basePrice: 300,  unit: 'pc', desc: 'Acción adicional para aplicar. Al impactar: DC 13 CON o envenenado 1 minuto.' },
  // ── Aceites mágicos ──
  { name: 'Aceite de agudeza +1',     category: 'Aceites',    basePrice: 3000, unit: 'pc', desc: 'El arma cuenta como mágica con +1 al ataque y daño durante 1 hora. Infrecuente.' },
  { name: 'Aceite de agudeza +2',     category: 'Aceites',    basePrice: 5000, unit: 'pc', desc: 'El arma cuenta como mágica con +2 al ataque y daño durante 1 hora. Raro.' },
  { name: 'Aceite de deslizamiento',  category: 'Aceites',    basePrice: 4000, unit: 'pc', desc: '(DMG) Efecto Freedom of Movement durante 8 horas. Inmune a terreno difícil y parálisis. Raro.' },
  { name: 'Aceite etéreo',            category: 'Aceites',    basePrice: 5000, unit: 'pc', desc: '(DMG) Efecto Etherealness durante 1 hora. El portador se vuelve etéreo. Muy raro.' },
  // ── Pociones de curación adicionales ──
  { name: 'Poción de curación superior', category: 'Pociones', basePrice: 2500, unit: 'pc', desc: 'Recupera 8d4+8 PG. Raro.' },
  { name: 'Poción de curación suprema',  category: 'Pociones', basePrice: 5000, unit: 'pc', desc: 'Recupera 10d4+20 PG. Muy raro.' },
  // ── Pociones de efecto especial ──
  { name: 'Poción de velocidad',      category: 'Pociones',   basePrice: 4000, unit: 'pc', desc: 'Efectos de Haste durante 1 minuto: movimiento doble, +2 CA, acción adicional. Raro.' },
  { name: 'Poción de invisibilidad',  category: 'Pociones',   basePrice: 3000, unit: 'pc', desc: 'Invisibilidad hasta atacar o lanzar un conjuro, o hasta 1 hora. Infrecuente.' },
  { name: 'Poción de resistencia',    category: 'Pociones',   basePrice: 2000, unit: 'pc', desc: 'Resistencia a un tipo de daño durante 1 hora (elegir al consumir). Infrecuente.' },
  // ── Pociones de atributo ──
  { name: 'Poción de fuerza de gigante menor',         category: 'Pociones', basePrice: 2000, unit: 'pc', desc: 'FUE aumenta a 21 durante 1 hora (sin efecto si ya es mayor). Infrecuente.' },
  { name: 'Poción de fuerza de gigante de piedra',     category: 'Pociones', basePrice: 3000, unit: 'pc', desc: 'FUE aumenta a 23 durante 1 hora. Raro.' },
  { name: 'Poción de fuerza de gigante de fuego',      category: 'Pociones', basePrice: 4000, unit: 'pc', desc: 'FUE aumenta a 25 durante 1 hora. Raro.' },
  { name: 'Poción de fuerza de gigante de nubes',      category: 'Pociones', basePrice: 5000, unit: 'pc', desc: 'FUE aumenta a 27 durante 1 hora. Muy raro.' },
  { name: 'Poción de fuerza de gigante de tormentas',  category: 'Pociones', basePrice: 5000, unit: 'pc', desc: 'FUE aumenta a 29 durante 1 hora. Legendario.' },
  { name: 'Poción de destreza',       category: 'Pociones',   basePrice: 2000, unit: 'pc', desc: '(Homebrew) DES aumenta a 21 durante 1 hora.' },
  { name: 'Poción de constitución',   category: 'Pociones',   basePrice: 2000, unit: 'pc', desc: '(Homebrew) CON aumenta a 21 durante 1 hora.' },
  { name: 'Poción de sabiduría',      category: 'Pociones',   basePrice: 2000, unit: 'pc', desc: '(Homebrew) SAB aumenta a 21 durante 1 hora.' },
  { name: 'Poción de inteligencia',   category: 'Pociones',   basePrice: 2000, unit: 'pc', desc: '(Homebrew) INT aumenta a 21 durante 1 hora.' },
  { name: 'Poción de carisma',        category: 'Pociones',   basePrice: 2000, unit: 'pc', desc: '(Homebrew) CAR aumenta a 21 durante 1 hora.' },
  // ── Pociones arcanas (homebrew: restauran espacios de conjuro) ──
  { name: 'Vial arcano de nivel 1',   category: 'Pociones Arcanas', basePrice: 500,  unit: 'pc', desc: '(Homebrew) Restaura 1 espacio de conjuro de nivel 1.' },
  { name: 'Vial arcano de nivel 2',   category: 'Pociones Arcanas', basePrice: 1000, unit: 'pc', desc: '(Homebrew) Restaura 1 espacio de conjuro de nivel 2.' },
  { name: 'Vial arcano de nivel 3',   category: 'Pociones Arcanas', basePrice: 2000, unit: 'pc', desc: '(Homebrew) Restaura 1 espacio de conjuro de nivel 3.' },
  { name: 'Vial arcano de nivel 4',   category: 'Pociones Arcanas', basePrice: 3500, unit: 'pc', desc: '(Homebrew) Restaura 1 espacio de conjuro de nivel 4.' },
  { name: 'Vial arcano de nivel 5',   category: 'Pociones Arcanas', basePrice: 5000, unit: 'pc', desc: '(Homebrew) Restaura 1 espacio de conjuro de nivel 5.' },
  // ── Venenos ──
  { name: 'Veneno básico (1 dosis)',           category: 'Venenos', basePrice: 1000, unit: 'pc', desc: 'Acción adicional para aplicar a un arma. Al impactar: DC 10 CON o 1d4 veneno.' },
  { name: 'Veneno de araña gigante (1 dosis)', category: 'Venenos', basePrice: 2000, unit: 'pc', desc: 'Al impactar: DC 11 CON o 2d6 veneno y paralizado 1 minuto.' },
  { name: 'Aceite de Taggit (1 dosis)',        category: 'Venenos', basePrice: 3000, unit: 'pc', desc: 'Veneno de contacto. DC 13 CON o inconsciente 24 horas (daño despierta).' },
  { name: 'Veneno de serpiente (1 dosis)',      category: 'Venenos', basePrice: 2000, unit: 'pc', desc: 'Al impactar: DC 11 CON o 3d6 veneno.' },
  { name: 'Veneno de wyverna (1 dosis)',        category: 'Venenos', basePrice: 5000, unit: 'pc', desc: 'Al impactar: DC 15 CON o 7d6 veneno. Muy buscado y difícil de encontrar.' },
];

export const SERVICES = [
  // ── Alojamiento ──
  { name: 'Posada (Mísero)',     category: 'Alojamiento',   basePrice: 7,     unit: 'pc/noche', desc: 'Suelo de una sala común, con paja.' },
  { name: 'Posada (Pobre)',      category: 'Alojamiento',   basePrice: 100,   unit: 'pc/noche', desc: 'Camastro en sala compartida.' },
  { name: 'Posada (Cómodo)',     category: 'Alojamiento',   basePrice: 500,   unit: 'pc/noche', desc: 'Habitación individual con lecho decente.' },
  { name: 'Posada (Adinerado)',  category: 'Alojamiento',   basePrice: 800,   unit: 'pc/noche', desc: 'Habitación privada de calidad.' },
  { name: 'Posada (Aristocrático)', category: 'Alojamiento', basePrice: 200000, unit: 'pc/noche', desc: 'Suite lujosa con servicio.' },
  // ── Comida ──
  { name: 'Comida (Miserable)',  category: 'Comida',        basePrice: 3,     unit: 'pc/día',   desc: 'Caldo aguado y pan duro.' },
  { name: 'Comida (Pobre)',      category: 'Comida',        basePrice: 60,    unit: 'pc/día',   desc: 'Menú básico de taberna.' },
  { name: 'Comida (Cómoda)',     category: 'Comida',        basePrice: 300,   unit: 'pc/día',   desc: 'Buena comida con variedad.' },
  { name: 'Comida (Adinerada)',  category: 'Comida',        basePrice: 800,   unit: 'pc/día',   desc: 'Manjares y vino de calidad.' },
  { name: 'Comida (Aristocrática)', category: 'Comida',    basePrice: 200000, unit: 'pc/día',  desc: 'Banquete completo con servicio.' },
  // ── Transporte ──
  { name: 'Carro de alquiler',   category: 'Transporte',   basePrice: 300,   unit: 'pc/milla', desc: 'Transporte por carretera.' },
  { name: 'Barcaza fluvial',     category: 'Transporte',   basePrice: 100,   unit: 'pc/milla', desc: 'Viaje por río o canal.' },
  { name: 'Barco de vela',       category: 'Transporte',   basePrice: 100,   unit: 'pc/milla', desc: 'Pasaje en embarcación mercante.' },
  { name: 'Bote de remos',       category: 'Transporte',   basePrice: 200,   unit: 'pc/hora',  desc: 'Alquiler de bote pequeño.' },
  // ── Animales ──
  { name: 'Caballo de monta',    category: 'Animales',     basePrice: 7500,  unit: 'pc',       desc: 'Velocidad 60 pies. Carga 480 lb.' },
  { name: 'Caballo de batalla',  category: 'Animales',     basePrice: 40000, unit: 'pc',       desc: 'Velocidad 60 pies. Entrenado para combate.' },
  { name: 'Pony',                category: 'Animales',     basePrice: 3000,  unit: 'pc',       desc: 'Velocidad 40 pies. Carga 225 lb.' },
  { name: 'Mula',                category: 'Animales',     basePrice: 800,   unit: 'pc',       desc: 'Velocidad 40 pies. Carga 420 lb.' },
  { name: 'Burro',               category: 'Animales',     basePrice: 800,   unit: 'pc',       desc: 'Velocidad 40 pies. Carga 420 lb.' },
  { name: 'Alforjas',            category: 'Animales',     basePrice: 400,   unit: 'pc',       desc: 'Aumenta capacidad de carga de montura.' },
  { name: 'Silla de montar',     category: 'Animales',     basePrice: 1000,  unit: 'pc',       desc: 'Silla de cuero para montura.' },
  { name: 'Barco de guerra',     category: 'Transporte',   basePrice: 2500000, unit: 'pc',     desc: 'Embarcación completa lista para combate.' },
  { name: 'Barco mercante',      category: 'Transporte',   basePrice: 1000000, unit: 'pc',     desc: 'Barco de vela para comercio.' },
];

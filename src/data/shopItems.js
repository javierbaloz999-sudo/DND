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

/**
 * Catálogo de ingredientes: normaliza nombres para buscar en supermercados,
 * permite convertir unidades caseras a gramos y da un precio referencial
 * (CLP, aprox. fines de 2026) para estimar el presupuesto sin conexión.
 * Los precios en vivo de Jumbo/Líder reemplazan estos valores cuando existen.
 */
export type Section =
  | 'verduleria' | 'carniceria' | 'pescaderia' | 'lacteos' | 'panaderia'
  | 'abarrotes' | 'especias' | 'congelados' | 'bebidas' | 'otros';

export const SECTION_LABEL: Record<Section, string> = {
  verduleria: '🥬 Verdulería',
  carniceria: '🥩 Carnicería',
  pescaderia: '🐟 Pescadería',
  lacteos: '🧀 Lácteos y huevos',
  panaderia: '🥖 Panadería',
  abarrotes: '🫙 Abarrotes',
  especias: '🧂 Especias y aliños',
  congelados: '🧊 Congelados',
  bebidas: '🍷 Bebidas y licores',
  otros: '🛒 Otros',
};

export const SECTION_ORDER: Section[] = [
  'verduleria', 'carniceria', 'pescaderia', 'lacteos', 'panaderia', 'abarrotes', 'especias', 'congelados', 'bebidas', 'otros',
];

export interface IngredientInfo {
  key: string;
  label: string;
  /** Término a buscar en el supermercado. */
  search: string;
  aliases: string[];
  section: Section;
  /** Gramos de 1 unidad ("1 cebolla" ≈ 150 g). */
  g?: number;
  /** Densidad g/ml para tazas y cucharadas. */
  d?: number;
  /** Precio referencial: CLP por kg (o por litro si líquido, o por unidad si per='un'). */
  ref?: number;
  per?: 'kg' | 'l' | 'un';
  /** Básico de despensa sugerido. */
  pantry?: boolean;
}

type Row = [key: string, label: string, search: string, aliases: string, section: Section, extra?: Partial<IngredientInfo>];

const ROWS: Row[] = [
  // Verdulería
  ['cebolla', 'Cebolla', 'cebolla', 'cebolla,cebollas', 'verduleria', { g: 150, ref: 1200 }],
  ['cebolla-morada', 'Cebolla morada', 'cebolla morada', 'cebolla morada', 'verduleria', { g: 150, ref: 1800 }],
  ['cebollin', 'Cebollín', 'cebollin', 'cebollin,cebolla de verdeo', 'verduleria', { g: 80, ref: 800, per: 'un' }],
  ['ajo', 'Ajo', 'ajo', 'ajo,ajos,diente de ajo,dientes de ajo', 'verduleria', { g: 5, ref: 9000 }],
  ['tomate', 'Tomate', 'tomate', 'tomate,tomates', 'verduleria', { g: 150, ref: 1800 }],
  ['papa', 'Papa', 'papa', 'papa,papas', 'verduleria', { g: 180, ref: 1200 }],
  ['zapallo', 'Zapallo camote', 'zapallo camote', 'zapallo camote,zapallo', 'verduleria', { g: 1000, ref: 1500 }],
  ['zapallo-italiano', 'Zapallo italiano', 'zapallo italiano', 'zapallo italiano,zapallitos italianos', 'verduleria', { g: 250, ref: 1800 }],
  ['zanahoria', 'Zanahoria', 'zanahoria', 'zanahoria,zanahorias', 'verduleria', { g: 120, ref: 1000 }],
  ['pimenton', 'Pimentón', 'pimenton rojo', 'pimenton,pimenton rojo,pimiento', 'verduleria', { g: 200, ref: 4000 }],
  ['aji-verde', 'Ají verde', 'aji verde', 'aji verde,aji cristal,aji', 'verduleria', { g: 20, ref: 5000 }],
  ['cilantro', 'Cilantro', 'cilantro', 'cilantro', 'verduleria', { g: 60, ref: 700, per: 'un' }],
  ['perejil', 'Perejil', 'perejil', 'perejil', 'verduleria', { g: 60, ref: 700, per: 'un' }],
  ['albahaca', 'Albahaca', 'albahaca', 'albahaca', 'verduleria', { g: 50, ref: 900, per: 'un' }],
  ['limon', 'Limón', 'limon', 'limon,limones,jugo de limon', 'verduleria', { g: 100, ref: 2200 }],
  ['palta', 'Palta', 'palta hass', 'palta,paltas', 'verduleria', { g: 200, ref: 5000 }],
  ['lechuga', 'Lechuga', 'lechuga', 'lechuga', 'verduleria', { g: 400, ref: 1200, per: 'un' }],
  ['acelga', 'Acelga', 'acelga', 'acelga,acelgas', 'verduleria', { g: 400, ref: 1300, per: 'un' }],
  ['espinaca', 'Espinaca', 'espinaca', 'espinaca,espinacas', 'verduleria', { g: 250, ref: 1500, per: 'un' }],
  ['betarraga', 'Betarraga', 'betarraga', 'betarraga,betarragas', 'verduleria', { g: 200, ref: 1500 }],
  ['porotos-verdes', 'Porotos verdes', 'porotos verdes', 'porotos verdes', 'verduleria', { ref: 3500 }],
  ['choclo', 'Choclo', 'choclo', 'choclo,choclos,choclo desgranado', 'verduleria', { g: 300, ref: 700, per: 'un' }],
  ['apio', 'Apio', 'apio', 'apio', 'verduleria', { g: 500, ref: 1500, per: 'un' }],
  ['pepino', 'Pepino', 'pepino', 'pepino', 'verduleria', { g: 300, ref: 800, per: 'un' }],
  ['jengibre', 'Jengibre', 'jengibre', 'jengibre', 'verduleria', { ref: 8000 }],
  ['brocoli', 'Brócoli', 'brocoli', 'brocoli', 'verduleria', { g: 400, ref: 1500, per: 'un' }],
  ['champinon', 'Champiñones', 'champinon', 'champinones,champinon', 'verduleria', { ref: 6000 }],
  ['frutilla', 'Frutilla', 'frutilla', 'frutillas,frutilla', 'verduleria', { g: 15, ref: 3000 }],
  ['platano', 'Plátano', 'platano', 'platano,platanos', 'verduleria', { g: 180, ref: 1300 }],
  ['naranja', 'Naranja', 'naranja', 'naranja,naranjas,jugo de naranja', 'verduleria', { g: 200, ref: 1500 }],
  ['manzana', 'Manzana', 'manzana', 'manzana,manzanas', 'verduleria', { g: 180, ref: 1500 }],
  ['durazno', 'Durazno', 'durazno', 'durazno,duraznos', 'verduleria', { g: 150, ref: 2000 }],
  // Carnicería
  ['carne-molida', 'Carne molida', 'carne molida', 'carne molida,posta molida', 'carniceria', { ref: 9500 }],
  ['carne-pino', 'Carne para pino', 'posta negra', 'carne picada,posta negra,carne para pino', 'carniceria', { ref: 11000 }],
  ['osobuco', 'Osobuco', 'osobuco', 'osobuco', 'carniceria', { ref: 8500 }],
  ['tapapecho', 'Tapapecho', 'tapapecho', 'tapapecho,asiento', 'carniceria', { ref: 9000 }],
  ['lomo-liso', 'Lomo liso', 'lomo liso', 'lomo liso,filete de vacuno,lomo de vacuno', 'carniceria', { ref: 16000 }],
  ['churrasco', 'Carne para churrasco', 'churrasco vacuno', 'churrasco,lomo para churrasco', 'carniceria', { ref: 14000 }],
  ['pollo-trutro', 'Trutro de pollo', 'trutro entero pollo', 'trutro de pollo,trutros de pollo,trutro entero,pollo trozado', 'carniceria', { g: 250, ref: 3800 }],
  ['pollo-pechuga', 'Pechuga de pollo', 'pechuga pollo', 'pechuga de pollo,pechugas de pollo,pechuga deshuesada', 'carniceria', { g: 300, ref: 7000 }],
  ['pollo-entero', 'Pollo entero', 'pollo entero', 'pollo entero', 'carniceria', { g: 2000, ref: 3200 }],
  ['pavo-pechuga', 'Pechuga de pavo', 'pechuga pavo', 'pechuga de pavo', 'carniceria', { ref: 9500 }],
  ['pavo-entero', 'Pavo entero', 'pavo entero', 'pavo entero,pavo', 'carniceria', { ref: 5500 }],
  ['costillar-cerdo', 'Costillar de cerdo', 'costillar cerdo', 'costillar de cerdo,costillar,costillas de cerdo', 'carniceria', { ref: 6800 }],
  ['cordero-pierna', 'Pierna de cordero', 'pierna cordero', 'pierna de cordero,cordero', 'carniceria', { ref: 12000 }],
  ['tocino', 'Tocino', 'tocino', 'tocino,tocineta', 'carniceria', { ref: 12000 }],
  // Pescadería
  ['merluza', 'Merluza', 'filete merluza', 'merluza,filete de merluza,filetes de merluza', 'pescaderia', { ref: 8500 }],
  ['salmon', 'Salmón', 'salmon', 'salmon', 'pescaderia', { ref: 15000 }],
  ['machas', 'Machas', 'machas', 'machas', 'pescaderia', { g: 25, ref: 16000 }],
  ['choritos', 'Choritos', 'choritos', 'choritos,choros', 'pescaderia', { ref: 3500 }],
  ['almejas', 'Almejas', 'almejas', 'almejas', 'pescaderia', { ref: 7000 }],
  ['mariscos-mix', 'Mix de mariscos', 'mix mariscos', 'mariscos surtidos,mix de mariscos,mariscos', 'pescaderia', { ref: 8000 }],
  ['camarones', 'Camarones', 'camarones', 'camarones', 'pescaderia', { ref: 14000 }],
  // Lácteos y huevos
  ['huevo', 'Huevo', 'huevos', 'huevo,huevos,yema,yemas,clara,claras', 'lacteos', { g: 55, ref: 280, per: 'un' }],
  ['leche', 'Leche', 'leche entera', 'leche,leche entera', 'lacteos', { d: 1.03, ref: 1100, per: 'l' }],
  ['leche-evaporada', 'Leche evaporada', 'leche evaporada', 'leche evaporada', 'lacteos', { ref: 5000 }],
  ['leche-condensada', 'Leche condensada', 'leche condensada', 'leche condensada', 'lacteos', { d: 1.3, ref: 5500 }],
  ['crema', 'Crema', 'crema de leche', 'crema,crema de leche,crema para batir', 'lacteos', { d: 1, ref: 5500, per: 'l' }],
  ['mantequilla', 'Mantequilla', 'mantequilla', 'mantequilla', 'lacteos', { d: 0.95, ref: 12000 }],
  ['queso-mantecoso', 'Queso mantecoso', 'queso mantecoso', 'queso mantecoso,queso gauda,queso laminado', 'lacteos', { ref: 11000 }],
  ['queso-parmesano', 'Queso parmesano', 'queso parmesano', 'queso parmesano,parmesano', 'lacteos', { d: 0.4, ref: 26000 }],
  ['queso-crema', 'Queso crema', 'queso crema', 'queso crema', 'lacteos', { ref: 9000 }],
  ['manjar', 'Manjar', 'manjar', 'manjar,dulce de leche', 'lacteos', { d: 1.3, ref: 4500 }],
  ['tofu', 'Tofu', 'tofu', 'tofu', 'lacteos', { ref: 9000 }],
  // Panadería
  ['pan-frica', 'Pan frica / amasado', 'pan amasado', 'pan frica,pan amasado,pan de hamburguesa', 'panaderia', { g: 100, ref: 2800 }],
  ['marraqueta', 'Marraqueta', 'marraqueta', 'marraqueta,pan batido', 'panaderia', { g: 100, ref: 2300 }],
  // Abarrotes
  ['harina', 'Harina', 'harina', 'harina,harina sin polvos de hornear', 'abarrotes', { d: 0.55, ref: 1200, pantry: true }],
  ['harina-ppp', 'Harina con polvos', 'harina con polvos de hornear', 'harina con polvos de hornear,harina con polvos', 'abarrotes', { d: 0.55, ref: 1400 }],
  ['azucar', 'Azúcar', 'azucar', 'azucar,azucar blanca', 'abarrotes', { d: 0.85, ref: 1300, pantry: true }],
  ['azucar-flor', 'Azúcar flor', 'azucar flor', 'azucar flor', 'abarrotes', { d: 0.5, ref: 3000 }],
  ['aceite', 'Aceite vegetal', 'aceite vegetal', 'aceite,aceite vegetal,aceite de maravilla,aceite para freir', 'abarrotes', { d: 0.92, ref: 2800, per: 'l', pantry: true }],
  ['aceite-oliva', 'Aceite de oliva', 'aceite de oliva', 'aceite de oliva', 'abarrotes', { d: 0.92, ref: 10000, per: 'l', pantry: true }],
  ['vinagre', 'Vinagre', 'vinagre', 'vinagre,vinagre de vino', 'abarrotes', { d: 1, ref: 1500, per: 'l', pantry: true }],
  ['manteca', 'Manteca', 'manteca vegetal', 'manteca,manteca vegetal', 'abarrotes', { d: 0.9, ref: 4500 }],
  ['arroz', 'Arroz', 'arroz grado 2', 'arroz', 'abarrotes', { d: 0.85, ref: 1900 }],
  ['fideos', 'Fideos', 'fideos', 'fideos,pasta,spaghetti', 'abarrotes', { ref: 1800 }],
  ['lentejas', 'Lentejas', 'lentejas', 'lentejas', 'abarrotes', { d: 0.8, ref: 2600 }],
  ['garbanzos', 'Garbanzos', 'garbanzos', 'garbanzos', 'abarrotes', { d: 0.8, ref: 3000 }],
  ['porotos-granados', 'Porotos granados', 'porotos granados', 'porotos granados', 'verduleria', { d: 0.75, ref: 4500 }],
  ['porotos', 'Porotos', 'porotos', 'porotos,porotos tortola,porotos negros', 'abarrotes', { d: 0.8, ref: 3000 }],
  ['arvejas', 'Arvejas', 'arvejas congeladas', 'arvejas,arvejitas', 'congelados', { d: 0.65, ref: 3500 }],
  ['choclo-congelado', 'Choclo congelado', 'choclo grano congelado', 'choclo congelado,granos de choclo', 'congelados', { d: 0.7, ref: 4000 }],
  ['frambuesa', 'Frambuesas', 'frambuesa congelada', 'frambuesas,frambuesa', 'congelados', { d: 0.5, ref: 6000 }],
  ['aceitunas', 'Aceitunas', 'aceitunas negras', 'aceitunas,aceitunas negras,aceitunas de azapa', 'abarrotes', { g: 5, ref: 8000 }],
  ['pasas', 'Pasas', 'pasas', 'pasas,pasas morenas,pasas rubias', 'abarrotes', { d: 0.6, ref: 6000 }],
  ['nueces', 'Nueces', 'nueces mariposa', 'nueces,nuez', 'abarrotes', { d: 0.5, ref: 14000 }],
  ['almendras', 'Almendras', 'almendras', 'almendras', 'abarrotes', { d: 0.6, ref: 16000 }],
  ['chancaca', 'Chancaca', 'chancaca', 'chancaca', 'abarrotes', { g: 250, ref: 4000 }],
  ['maicena', 'Maicena', 'maicena', 'maicena,fecula de maiz', 'abarrotes', { d: 0.6, ref: 3000 }],
  ['semola', 'Sémola', 'semola', 'semola', 'abarrotes', { d: 0.7, ref: 2600 }],
  ['avena', 'Avena', 'avena', 'avena,avena instantanea', 'abarrotes', { d: 0.4, ref: 2500 }],
  ['cacao', 'Cacao amargo', 'cacao amargo', 'cacao,cacao amargo,cocoa', 'abarrotes', { d: 0.45, ref: 16000 }],
  ['chocolate', 'Chocolate', 'chocolate para cocinar', 'chocolate,chocolate amargo,chocolate bitter', 'abarrotes', { ref: 13000 }],
  ['polvos-hornear', 'Polvos de hornear', 'polvos de hornear', 'polvos de hornear,polvo de hornear', 'abarrotes', { d: 0.9, ref: 10000, pantry: true }],
  ['levadura', 'Levadura', 'levadura', 'levadura,levadura seca', 'abarrotes', { d: 0.6, ref: 15000 }],
  ['vainilla', 'Esencia de vainilla', 'esencia vainilla', 'esencia de vainilla,vainilla', 'abarrotes', { d: 1, ref: 15000, per: 'l', pantry: true }],
  ['mote', 'Mote de trigo', 'mote trigo', 'mote,mote de trigo', 'abarrotes', { d: 0.7, ref: 2600 }],
  ['huesillos', 'Huesillos', 'huesillos', 'huesillos,huesillo', 'abarrotes', { g: 15, ref: 7500 }],
  ['salsa-soya', 'Salsa de soya', 'salsa de soya', 'salsa de soya,soya', 'abarrotes', { d: 1.1, ref: 6000, per: 'l' }],
  ['tahini', 'Tahini', 'tahini', 'tahini,pasta de sesamo', 'abarrotes', { d: 1, ref: 15000 }],
  ['caldo', 'Caldo en cubo', 'caldo de verduras', 'caldo,cubo de caldo,caldo en cubo', 'abarrotes', { g: 10, ref: 25000 }],
  ['salsa-tomate', 'Salsa de tomate', 'salsa de tomate', 'salsa de tomate,pomarola', 'abarrotes', { g: 200, ref: 4500 }],
  ['mayonesa', 'Mayonesa', 'mayonesa', 'mayonesa', 'abarrotes', { d: 0.95, ref: 6000 }],
  ['cafe', 'Café instantáneo', 'cafe instantaneo', 'cafe,cafe instantaneo', 'abarrotes', { d: 0.3, ref: 40000 }],
  // Especias
  ['sal', 'Sal', 'sal', 'sal,sal fina,sal de mar', 'especias', { d: 1.2, ref: 700, pantry: true }],
  ['pimienta', 'Pimienta', 'pimienta negra', 'pimienta,pimienta negra', 'especias', { d: 0.5, ref: 35000, pantry: true }],
  ['comino', 'Comino', 'comino molido', 'comino', 'especias', { d: 0.5, ref: 22000, pantry: true }],
  ['oregano', 'Orégano', 'oregano', 'oregano', 'especias', { d: 0.3, ref: 22000, pantry: true }],
  ['aji-color', 'Ají de color', 'aji de color', 'aji de color,paprika,pimenton dulce', 'especias', { d: 0.5, ref: 22000, pantry: true }],
  ['merken', 'Merkén', 'merken', 'merken', 'especias', { d: 0.5, ref: 35000 }],
  ['laurel', 'Laurel', 'laurel', 'laurel,hoja de laurel,hojas de laurel', 'especias', { g: 0.3, ref: 60000, pantry: true }],
  ['canela', 'Canela', 'canela', 'canela,canela en rama,canela molida', 'especias', { g: 3, d: 0.5, ref: 35000 }],
  ['clavo-olor', 'Clavo de olor', 'clavo de olor', 'clavo de olor,clavos de olor', 'especias', { g: 0.2, ref: 60000 }],
  ['nuez-moscada', 'Nuez moscada', 'nuez moscada', 'nuez moscada', 'especias', { d: 0.5, ref: 60000 }],
  // Bebidas / licores
  ['vino-blanco', 'Vino blanco', 'vino blanco', 'vino blanco', 'bebidas', { d: 1, ref: 4500, per: 'l' }],
  ['vino-tinto', 'Vino tinto', 'vino tinto', 'vino tinto', 'bebidas', { d: 1, ref: 4500, per: 'l' }],
  ['aguardiente', 'Aguardiente', 'aguardiente', 'aguardiente,pisco', 'bebidas', { d: 1, ref: 12000, per: 'l' }],
  ['agua', 'Agua', 'agua', 'agua,agua hirviendo,agua fria,agua tibia', 'otros', { d: 1, ref: 0, per: 'l', pantry: true }],
];

export const INGREDIENTS: IngredientInfo[] = ROWS.map(([key, label, search, aliases, section, extra]) => ({
  key,
  label,
  search,
  aliases: aliases.split(','),
  section,
  per: 'kg',
  ...extra,
}));

export const ING_BY_KEY: Record<string, IngredientInfo> = Object.fromEntries(INGREDIENTS.map((i) => [i.key, i]));

export function fold(s: string): string {
  return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim();
}

// alias → key, ordenado del más largo al más corto para que "cebolla morada" gane a "cebolla"
const ALIAS_INDEX: [string, string][] = INGREDIENTS.flatMap((i) => i.aliases.map((a) => [fold(a), i.key] as [string, string]))
  .sort((a, b) => b[0].length - a[0].length);

/** Busca el ingrediente del catálogo que corresponde a un texto libre. */
export function matchIngredient(text: string): IngredientInfo | undefined {
  const t = ` ${fold(text)} `;
  for (const [alias, key] of ALIAS_INDEX) {
    if (t.includes(` ${alias} `)) return ING_BY_KEY[key];
  }
  return undefined;
}

const STOP = new Set([
  'de', 'del', 'la', 'el', 'los', 'las', 'en', 'con', 'y', 'o', 'a', 'al', 'para', 'sin', 'un', 'una', 'unos', 'unas',
  'picado', 'picada', 'picados', 'picadas', 'fresco', 'fresca', 'frescos', 'frescas', 'grande', 'grandes', 'mediano', 'mediana',
  'medianos', 'medianas', 'chico', 'chica', 'chicos', 'chicas', 'pequeno', 'pequena', 'deshuesado', 'deshuesada', 'deshuesadas',
  'rallado', 'rallada', 'molido', 'molida', 'trozado', 'trozada', 'trozos', 'cubos', 'pluma', 'cortado', 'cortada', 'finamente',
  'diente', 'dientes', 'cucharada', 'cucharadas', 'cucharadita', 'cucharaditas', 'taza', 'tazas', 'gramos', 'g', 'kg', 'ml', 'litro',
  'litros', 'pizca', 'gusto', 'atado', 'rama', 'ramas', 'hoja', 'hojas', 'aprox', 'maduro', 'madura', 'maduros', 'maduras',
  'cocido', 'cocida', 'cocidos', 'cocidas', 'tibia', 'tibio', 'fria', 'frio', 'derretida', 'derretido', 'blanda', 'temperatura', 'ambiente',
]);

/**
 * Normaliza un ingrediente a un término de búsqueda de supermercado.
 * "2 dientes de ajo" → "ajo" ; "pechuga de pollo deshuesada" → "pechuga pollo"
 */
export function searchTermFor(text: string, key?: string): string {
  const info = key ? ING_BY_KEY[key] : matchIngredient(text);
  if (info) return info.search;
  const words = fold(text).split(' ').filter((w) => w && !/^\d/.test(w) && !STOP.has(w));
  return words.slice(0, 3).join(' ') || fold(text);
}

export function ingredientKeyFor(ing: { key?: string; name: string }): string {
  return ing.key ?? matchIngredient(ing.name)?.key ?? `x:${searchTermFor(ing.name)}`;
}

export function sectionFor(ing: { key?: string; name: string }): Section {
  const info = ing.key ? ING_BY_KEY[ing.key] : matchIngredient(ing.name);
  return info?.section ?? 'otros';
}

export const DEFAULT_PANTRY = INGREDIENTS.filter((i) => i.pantry).map((i) => ({ key: i.key, label: i.label }));

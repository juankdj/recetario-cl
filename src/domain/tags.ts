export type TagId = string; // "<dimension>:<valor>"

export interface TagDimension {
  id: string;
  label: string;
  values: { id: string; label: string; emoji?: string }[];
  /** Se calcula a partir de la receta, no se guarda en tags. */
  computed?: boolean;
  /** Solo aplica a postres. */
  onlyDessert?: boolean;
}

export const DIMENSIONS: TagDimension[] = [
  {
    id: 'proteina',
    label: 'Proteína',
    values: [
      { id: 'vacuno', label: 'Vacuno', emoji: '🥩' },
      { id: 'cerdo', label: 'Cerdo', emoji: '🐖' },
      { id: 'pollo', label: 'Pollo', emoji: '🍗' },
      { id: 'pavo', label: 'Pavo', emoji: '🦃' },
      { id: 'cordero', label: 'Cordero', emoji: '🐑' },
      { id: 'pescado', label: 'Pescado', emoji: '🐟' },
      { id: 'mariscos', label: 'Mariscos', emoji: '🦐' },
      { id: 'huevo', label: 'Huevo', emoji: '🥚' },
      { id: 'legumbres', label: 'Legumbres', emoji: '🫘' },
      { id: 'tofu', label: 'Tofu / soya', emoji: '🧈' },
      { id: 'sin-animal', label: 'Sin proteína animal', emoji: '🌱' },
    ],
  },
  {
    id: 'estacion',
    label: 'Estación',
    values: [
      { id: 'verano', label: 'Verano', emoji: '☀️' },
      { id: 'otono', label: 'Otoño', emoji: '🍂' },
      { id: 'invierno', label: 'Invierno', emoji: '❄️' },
      { id: 'primavera', label: 'Primavera', emoji: '🌸' },
    ],
  },
  {
    id: 'tipo',
    label: 'Tipo de plato',
    values: [
      { id: 'entrada', label: 'Entrada' },
      { id: 'fondo', label: 'Plato de fondo' },
      { id: 'sopa', label: 'Sopa / caldo / crema' },
      { id: 'ensalada', label: 'Ensalada' },
      { id: 'acompanamiento', label: 'Acompañamiento' },
      { id: 'picoteo', label: 'Picoteo' },
      { id: 'sandwich', label: 'Sándwich' },
      { id: 'once', label: 'Desayuno / once' },
      { id: 'postre', label: 'Postre' },
      { id: 'bebida', label: 'Bebida' },
    ],
  },
  {
    id: 'postre',
    label: 'Postres',
    onlyDessert: true,
    values: [
      { id: 'queques', label: 'Queques y tortas' },
      { id: 'kuchenes', label: 'Kuchenes' },
      { id: 'frios', label: 'Postres fríos' },
      { id: 'helados', label: 'Helados' },
      { id: 'galletas', label: 'Galletas' },
      { id: 'masas', label: 'Masas dulces' },
      { id: 'fruta', label: 'Con fruta de estación' },
    ],
  },
  {
    id: 'cocina',
    label: 'Cocina',
    values: [
      { id: 'chilena', label: 'Chilena tradicional' },
      { id: 'latina', label: 'Latinoamericana' },
      { id: 'mediterranea', label: 'Mediterránea' },
      { id: 'asiatica', label: 'Asiática' },
      { id: 'otra', label: 'Otra' },
    ],
  },
  {
    id: 'ocasion',
    label: 'Ocasión',
    values: [
      { id: 'diario', label: 'Día a día' },
      { id: 'asado', label: 'Asado' },
      { id: 'fiestas-patrias', label: 'Fiestas Patrias' },
      { id: 'navidad', label: 'Navidad / Año Nuevo' },
      { id: 'cumpleanos', label: 'Cumpleaños' },
      { id: 'muchos', label: 'Para muchos' },
      { id: 'ninos', label: 'Con niños' },
    ],
  },
  {
    id: 'tiempo',
    label: 'Tiempo total',
    computed: true,
    values: [
      { id: 'lt15', label: 'Menos de 15 min' },
      { id: '15-30', label: '15–30 min' },
      { id: '30-60', label: '30–60 min' },
      { id: 'gt60', label: 'Más de 60 min' },
    ],
  },
  {
    id: 'dificultad',
    label: 'Dificultad',
    computed: true,
    values: [
      { id: 'facil', label: 'Fácil' },
      { id: 'media', label: 'Media' },
      { id: 'dificil', label: 'Difícil' },
    ],
  },
  {
    id: 'presupuesto',
    label: 'Presupuesto',
    computed: true,
    values: [
      { id: 'economico', label: 'Económico' },
      { id: 'medio', label: 'Medio' },
      { id: 'alto', label: 'Alto' },
    ],
  },
  {
    id: 'dieta',
    label: 'Dieta',
    values: [
      { id: 'vegetariana', label: 'Vegetariana' },
      { id: 'vegana', label: 'Vegana' },
      { id: 'sin-gluten', label: 'Sin gluten' },
      { id: 'sin-lactosa', label: 'Sin lactosa' },
      { id: 'baja-azucar', label: 'Baja en azúcar' },
    ],
  },
  {
    id: 'metodo',
    label: 'Método',
    values: [
      { id: 'horno', label: 'Horno' },
      { id: 'olla', label: 'Olla' },
      { id: 'sarten', label: 'Sartén' },
      { id: 'parrilla', label: 'Parrilla' },
      { id: 'airfryer', label: 'Airfryer' },
      { id: 'presion', label: 'Olla a presión' },
      { id: 'sin-coccion', label: 'Sin cocción' },
    ],
  },
  {
    // Clasificaciones sugeridas adicionales
    id: 'extra',
    label: 'Prácticas',
    values: [
      { id: 'congelable', label: 'Se puede congelar' },
      { id: 'una-olla', label: 'Una sola olla' },
      { id: 'lonchera', label: 'Para llevar / lonchera' },
      { id: 'sobras', label: 'Aprovecha sobras' },
      { id: 'meal-prep', label: 'Rinde para la semana' },
    ],
  },
];

export const DIM_BY_ID = Object.fromEntries(DIMENSIONS.map((d) => [d.id, d]));

export function tagLabel(tag: TagId, custom: { id: string; label: string }[] = []): string {
  const [dim, val] = tag.split(':');
  if (dim === 'propia') return custom.find((c) => c.id === val)?.label ?? val;
  return DIM_BY_ID[dim]?.values.find((v) => v.id === val)?.label ?? val;
}

export type Season = 'verano' | 'otono' | 'invierno' | 'primavera';

/** Hemisferio sur: verano dic-feb, otoño mar-may, invierno jun-ago, primavera sep-nov. */
export function seasonFor(date = new Date()): Season {
  const m = date.getMonth(); // 0 = enero
  if (m === 11 || m <= 1) return 'verano';
  if (m <= 4) return 'otono';
  if (m <= 7) return 'invierno';
  return 'primavera';
}

export const SEASON_LABEL: Record<Season, string> = {
  verano: 'verano',
  otono: 'otoño',
  invierno: 'invierno',
  primavera: 'primavera',
};

export function timeBucket(totalMin: number): string {
  if (totalMin < 15) return 'lt15';
  if (totalMin <= 30) return '15-30';
  if (totalMin <= 60) return '30-60';
  return 'gt60';
}

export function budgetBucket(costPerServing: number): 'economico' | 'medio' | 'alto' {
  if (costPerServing < 1500) return 'economico';
  if (costPerServing <= 3500) return 'medio';
  return 'alto';
}

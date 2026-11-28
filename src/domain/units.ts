import type { BaseUnit } from '../../shared/supermarkets/types.ts';
import type { RecipeIngredient, Unit } from './types.ts';
import { ING_BY_KEY, matchIngredient, type IngredientInfo } from './ingredients.ts';

export const UNIT_LABEL: Record<Unit, [string, string]> = {
  g: ['g', 'g'],
  kg: ['kg', 'kg'],
  ml: ['ml', 'ml'],
  l: ['litro', 'litros'],
  un: ['', ''],
  cda: ['cucharada', 'cucharadas'],
  cdta: ['cucharadita', 'cucharaditas'],
  taza: ['taza', 'tazas'],
  diente: ['diente', 'dientes'],
  pizca: ['pizca', 'pizcas'],
  al_gusto: ['al gusto', 'al gusto'],
  atado: ['atado', 'atados'],
  rama: ['rama', 'ramas'],
  lata: ['lata', 'latas'],
  sobre: ['sobre', 'sobres'],
  hoja: ['hoja', 'hojas'],
  trozo: ['trozo', 'trozos'],
};

export const UNITS = Object.keys(UNIT_LABEL) as Unit[];

const ML: Partial<Record<Unit, number>> = { ml: 1, l: 1000, cda: 15, cdta: 5, taza: 240 };

const FRACTIONS: [number, string][] = [
  [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾'],
];

/** 1.5 → "1 ½" ; 0.333 → "⅓" ; 437.5 g → "440" */
export function formatQty(n: number, unit: Unit): string {
  if (unit === 'g' || unit === 'ml') {
    if (n >= 100) return String(Math.round(n / 10) * 10);
    if (n >= 10) return String(Math.round(n));
    return String(Math.round(n * 10) / 10).replace('.', ',');
  }
  const whole = Math.floor(n + 0.02);
  const rest = n - whole;
  if (rest < 0.08) return String(whole || (n > 0 ? '¼' : 0));
  for (const [v, s] of FRACTIONS) if (Math.abs(rest - v) < 0.07) return whole ? `${whole} ${s}` : s;
  if (rest > 0.9) return String(whole + 1);
  return (Math.round(n * 10) / 10).toString().replace('.', ',');
}

export function formatIngredient(ing: RecipeIngredient, factor = 1): { qty: string; text: string } {
  if (ing.unit === 'al_gusto' || ing.qty == null) {
    return { qty: '', text: `${ing.name}${ing.unit === 'al_gusto' ? ' (al gusto)' : ''}` };
  }
  const n = ing.qty * factor;
  const [sing, plur] = UNIT_LABEL[ing.unit];
  const u = n > 1.01 ? plur : sing;
  const q = formatQty(n, ing.unit);
  const needsDe = u && !['g', 'kg', 'ml'].includes(ing.unit);
  return { qty: [q, u].filter(Boolean).join(' '), text: `${needsDe ? 'de ' : ''}${ing.name}` };
}

export function infoFor(ing: { key?: string; name: string }): IngredientInfo | undefined {
  return ing.key ? ING_BY_KEY[ing.key] : matchIngredient(ing.name);
}

/**
 * Convierte una cantidad de receta a unidad base (g, ml o un) usando el catálogo.
 * Devuelve undefined si no se puede cuantificar ("sal al gusto").
 */
export function toBase(qty: number | undefined, unit: Unit, info?: IngredientInfo): { amount: number; unit: BaseUnit } | undefined {
  if (qty == null || unit === 'al_gusto') return undefined;
  if (unit === 'g') return { amount: qty, unit: 'g' };
  if (unit === 'kg') return { amount: qty * 1000, unit: 'g' };
  if (unit === 'pizca') return { amount: qty * 0.5, unit: 'g' };
  const ml = ML[unit];
  if (ml) {
    const amount = qty * ml;
    // líquidos se quedan en ml; sólidos medidos en tazas/cucharadas pasan a gramos
    if (info && info.per !== 'l' && info.per !== 'un' && info.d) return { amount: amount * info.d, unit: 'g' };
    return { amount, unit: 'ml' };
  }
  // unidades contables (un, diente, atado, lata, ...)
  if (info?.g && info.per === 'kg') return { amount: qty * info.g, unit: 'g' };
  return { amount: qty, unit: 'un' };
}

/** Convierte entre g/ml/un usando densidad o gramos por unidad. */
export function convertBase(
  v: { amount: number; unit: BaseUnit },
  to: BaseUnit,
  info?: IngredientInfo,
): number | undefined {
  if (v.unit === to) return v.amount;
  const d = info?.d ?? 1;
  const grams = v.unit === 'g' ? v.amount : v.unit === 'ml' ? v.amount * d : info?.g ? v.amount * info.g : undefined;
  if (grams == null) return undefined;
  if (to === 'g') return grams;
  if (to === 'ml') return grams / d;
  return info?.g ? grams / info.g : undefined;
}

/** Costo referencial (sin conexión) de una cantidad, en CLP. */
export function refCost(ing: RecipeIngredient, factor = 1): number | undefined {
  const info = infoFor(ing);
  if (!info?.ref) return info ? 0 : undefined;
  const base = toBase(ing.qty != null ? ing.qty * factor : undefined, ing.unit, info);
  if (!base) return 0;
  if (info.per === 'un') {
    const n = convertBase(base, 'un', info) ?? base.amount;
    return n * info.ref;
  }
  const target = info.per === 'l' ? 'ml' : 'g';
  const n = convertBase(base, target, info);
  return n == null ? undefined : (n / 1000) * info.ref;
}

export function formatBase(v: { amount: number; unit: BaseUnit }): string {
  if (v.unit === 'g') return v.amount >= 1000 ? `${fmtNum(v.amount / 1000)} kg` : `${Math.round(v.amount)} g`;
  if (v.unit === 'ml') return v.amount >= 1000 ? `${fmtNum(v.amount / 1000)} L` : `${Math.round(v.amount)} ml`;
  return `${fmtNum(v.amount)} un.`;
}

function fmtNum(n: number) {
  return (Math.round(n * 100) / 100).toString().replace('.', ',');
}

export const clp = (n: number | undefined) =>
  n == null || !Number.isFinite(n) ? '—' : '$' + Math.round(n).toLocaleString('es-CL');

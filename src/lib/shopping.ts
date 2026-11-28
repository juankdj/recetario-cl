import type { BaseUnit, Product, StoreId } from '../../shared/supermarkets/types.ts';
import type { Recipe, RecipeIngredient } from '../domain/types.ts';
import { fold, ingredientKeyFor, ING_BY_KEY, matchIngredient, searchTermFor, sectionFor, type IngredientInfo, type Section } from '../domain/ingredients.ts';
import { convertBase, infoFor, refCost, toBase } from '../domain/units.ts';

export const STORES: { id: StoreId; name: string; color: string }[] = [
  { id: 'jumbo', name: 'Jumbo', color: '#16a34a' },
  { id: 'lider', name: 'Líder', color: '#2563eb' },
];

export type Need = { amount: number; unit: BaseUnit };

export interface PurchasePlan {
  product: Product;
  /** Envases a comprar (granel: 1). */
  packs: number;
  /** Lo que se paga en caja. */
  realCost: number;
  /** Costo de la cantidad que usa la receta. */
  usedCost: number;
  /** "Pide 300 g, viene en 1 kg" */
  explain: string;
  /** No se pudo comparar cantidades; se asume 1 envase. */
  approx: boolean;
}

/** Calcula cuánto comprar de un producto para cubrir una necesidad. */
export function planPurchase(need: Need | undefined, product: Product, info?: IngredientInfo): PurchasePlan {
  const fmt = (v: Need) => fmtNeed(v);
  if (!need) {
    return { product, packs: 1, realCost: product.price, usedCost: product.price, explain: '1 envase', approx: true };
  }
  if (product.soldByWeight && product.unitPrice && product.unitPriceUnit === 'kg') {
    const g = convertBase(need, 'g', info);
    if (g != null) {
      const cost = (g / 1000) * product.unitPrice;
      return { product, packs: 1, realCost: Math.max(cost, 0), usedCost: cost, explain: `${fmt(need)} a granel (${clpShort(product.unitPrice)}/kg)`, approx: false };
    }
  }
  if (product.pack) {
    const n = convertBase(need, product.pack.unit, info);
    if (n != null && product.pack.amount > 0) {
      const packs = Math.max(1, Math.ceil(n / product.pack.amount - 1e-6));
      const usedCost = (n / product.pack.amount) * product.price;
      const packTxt = fmt(product.pack);
      const explain = packs === 1
        ? `Pide ${fmt(need)} · viene en ${packTxt}`
        : `Pide ${fmt(need)} · ${packs} envases de ${packTxt}`;
      return { product, packs, realCost: packs * product.price, usedCost, explain, approx: false };
    }
  }
  if (product.unitPrice && product.unitPriceUnit) {
    const target: BaseUnit = product.unitPriceUnit === 'kg' ? 'g' : product.unitPriceUnit === 'l' ? 'ml' : 'un';
    const n = convertBase(need, target, info);
    if (n != null) {
      const per = target === 'un' ? n : n / 1000;
      const usedCost = per * product.unitPrice;
      const packs = Math.max(1, Math.ceil(usedCost / product.price - 1e-6));
      return { product, packs, realCost: packs * product.price, usedCost, explain: `Pide ${fmt(need)}`, approx: false };
    }
  }
  return { product, packs: 1, realCost: product.price, usedCost: product.price, explain: `Pide ${fmt(need)} · 1 envase (formato no informado)`, approx: true };
}

/**
 * Qué tan bien calza un producto con el término buscado.
 * Penaliza productos derivados ("Aceite de palta" al buscar "palta").
 */
export function relevance(productName: string, term: string): number {
  const name = fold(productName);
  const words = fold(term).split(' ').filter((w) => w.length > 1);
  if (!words.length) return 0;
  const nameWords = name.split(' ');
  const stem = (w: string) => w.replace(/(es|s)$/, '');
  const has = (w: string) => nameWords.some((nw) => stem(nw) === stem(w) || nw.startsWith(w));
  const hits = words.filter(has).length;
  let score = hits / words.length;
  if (stem(nameWords[0]) === stem(words[0])) score += 0.5;
  const DERIVED = ['aceite', 'aderezo', 'salsa', 'jugo', 'nectar', 'galleta', 'galletas', 'helado', 'yogur', 'yoghurt', 'sopa', 'crema', 'pasta', 'mermelada', 'chips', 'snack', 'bebida', 'polvo', 'esencia', 'shampoo', 'jabon'];
  if (DERIVED.includes(nameWords[0]) && !words.includes(nameWords[0])) score -= 0.6;
  return score;
}

/** Elige automáticamente el producto que cubre la necesidad al menor costo real entre los más relevantes. */
export function pickBest(products: Product[], term: string, need: Need | undefined, info?: IngredientInfo): PurchasePlan | undefined {
  const scored = products
    .filter((p) => p.inStock)
    .map((p, rank) => ({ p, rank, score: relevance(p.name, term) }))
    .filter((x) => x.score >= 1);
  if (!scored.length) return undefined;
  const top = Math.max(...scored.map((x) => x.score));
  const candidates = scored.filter((x) => x.score >= top - 0.01).sort((a, b) => a.rank - b.rank).slice(0, 6);
  const plans = candidates.map((x) => planPurchase(need, x.p, info));
  return plans.sort((a, b) => a.realCost - b.realCost || a.usedCost - b.usedCost)[0];
}

// ───────────── Consolidación de lista de compras ─────────────

export interface ShoppingLine {
  id: string; // ingredientKey
  label: string;
  term: string;
  section: Section;
  info?: IngredientInfo;
  /** Necesidades sumadas por unidad base (si no son convertibles quedan separadas). */
  needs: Need[];
  /** Hay ingredientes "al gusto" o sin cantidad. */
  unquantified: boolean;
  fromRecipes: string[];
  inPantry: boolean;
}

export function lineKey(ing: RecipeIngredient) {
  return ingredientKeyFor(ing);
}

export function consolidate(
  items: { recipe: Recipe; factor: number }[],
  pantryKeys: Set<string>,
  extras: RecipeIngredient[] = [],
): ShoppingLine[] {
  const map = new Map<string, ShoppingLine>();
  const add = (ing: RecipeIngredient, factor: number, from: string) => {
    const key = lineKey(ing);
    const info = infoFor(ing);
    let line = map.get(key);
    if (!line) {
      line = {
        id: key,
        label: info?.label ?? capitalize(ing.name),
        term: searchTermFor(ing.name, ing.key),
        section: sectionFor(ing),
        info,
        needs: [],
        unquantified: false,
        fromRecipes: [],
        inPantry: pantryKeys.has(key),
      };
      map.set(key, line);
    }
    if (from && !line.fromRecipes.includes(from)) line.fromRecipes.push(from);
    const base = toBase(ing.qty != null ? ing.qty * factor : undefined, ing.unit, info);
    if (!base) {
      line.unquantified = true;
      return;
    }
    // intenta sumar a una necesidad existente convertible
    for (const n of line.needs) {
      const c = convertBase(base, n.unit, info);
      if (c != null) {
        n.amount += c;
        return;
      }
    }
    line.needs.push({ ...base });
  };
  for (const { recipe, factor } of items) for (const ing of recipe.ingredients) add(ing, factor, recipe.name);
  for (const e of extras) add(e, 1, '');
  return [...map.values()];
}

/** Una sola necesidad representativa para comprar (la primera; las demás se avisan). */
export function primaryNeed(line: ShoppingLine): Need | undefined {
  if (!line.needs.length) return undefined;
  if (line.needs.length === 1) return line.needs[0];
  // intenta llevar todo a gramos
  const total = line.needs.reduce<number | undefined>((acc, n) => {
    const g = convertBase(n, 'g', line.info);
    return acc == null || g == null ? undefined : acc + g;
  }, 0);
  return total != null ? { amount: total, unit: 'g' } : line.needs[0];
}

// ───────────── Comparación ─────────────

export interface LineQuote {
  line: ShoppingLine;
  byStore: Partial<Record<StoreId, PurchasePlan>>;
  cheapest?: StoreId;
}

export interface Comparison {
  quotes: LineQuote[];
  totals: Record<StoreId, { total: number; missing: number }>;
  combo: { total: number; missing: number; byStore: Record<StoreId, number> };
}

export function compare(
  lines: ShoppingLine[],
  choose: (line: ShoppingLine, store: StoreId) => PurchasePlan | undefined,
): Comparison {
  const totals = Object.fromEntries(STORES.map((s) => [s.id, { total: 0, missing: 0 }])) as Comparison['totals'];
  const combo = { total: 0, missing: 0, byStore: Object.fromEntries(STORES.map((s) => [s.id, 0])) as Record<StoreId, number> };
  const quotes: LineQuote[] = [];
  for (const line of lines) {
    if (line.inPantry) continue;
    const byStore: LineQuote['byStore'] = {};
    for (const s of STORES) {
      const plan = choose(line, s.id);
      if (plan) {
        byStore[s.id] = plan;
        totals[s.id].total += plan.realCost;
      } else totals[s.id].missing++;
    }
    const avail = STORES.filter((s) => byStore[s.id]);
    let cheapest: StoreId | undefined;
    if (avail.length) {
      cheapest = avail.sort((a, b) => byStore[a.id]!.realCost - byStore[b.id]!.realCost)[0].id;
      combo.total += byStore[cheapest]!.realCost;
      combo.byStore[cheapest] += byStore[cheapest]!.realCost;
    } else combo.missing++;
    quotes.push({ line, byStore, cheapest });
  }
  return { quotes, totals, combo };
}

// ───────────── Costo de receta ─────────────

export function recipeRefCost(recipe: Recipe, factor = 1): { total: number; unknown: number } {
  let total = 0, unknown = 0;
  for (const ing of recipe.ingredients) {
    const c = refCost(ing, factor);
    if (c == null) unknown++;
    else total += c;
  }
  return { total, unknown };
}

export function fmtNeed(v: Need): string {
  const r = (n: number) => (Math.round(n * 100) / 100).toLocaleString('es-CL');
  if (v.unit === 'g') return v.amount >= 1000 ? `${r(v.amount / 1000)} kg` : `${Math.round(v.amount)} g`;
  if (v.unit === 'ml') return v.amount >= 1000 ? `${r(v.amount / 1000)} L` : `${Math.round(v.amount)} ml`;
  return `${r(Math.ceil(v.amount * 4) / 4)} un.`;
}

function clpShort(n: number) {
  return '$' + Math.round(n).toLocaleString('es-CL');
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export { ING_BY_KEY, matchIngredient };

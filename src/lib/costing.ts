import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { db } from '../db.ts';
import type { PriceCacheEntry, PreferredProduct, Recipe, StoreId } from '../domain/types.ts';
import { refCost } from '../domain/units.ts';
import { cacheId } from './prices.ts';
import { consolidate, lineKey, pickBest, planPurchase, primaryNeed, STORES, type PurchasePlan, type ShoppingLine } from './shopping.ts';

export type Chooser = (line: ShoppingLine, store: StoreId) => (PurchasePlan & { preferred?: boolean }) | undefined;

export function makeChooser(priceMap: Map<string, PriceCacheEntry>, preferred: Map<string, PreferredProduct>): Chooser {
  return (line, store) => {
    const need = primaryNeed(line);
    const pref = preferred.get(`${line.id}|${store}`);
    if (pref) {
      // usa el precio más reciente del producto preferido si aparece en la caché
      const fresh = priceMap.get(cacheId(store, line.term))?.products.find((p) => p.sku === pref.product.sku);
      return { ...planPurchase(need, fresh ?? pref.product, line.info), preferred: true };
    }
    const entry = priceMap.get(cacheId(store, line.term));
    if (!entry?.products.length) return undefined;
    return pickBest(entry.products, line.term, need, line.info);
  };
}

export function usePriceContext() {
  const cache = useLiveQuery(() => db.priceCache.toArray(), []);
  const prefs = useLiveQuery(() => db.preferred.toArray(), []);
  return useMemo(() => {
    const priceMap = new Map((cache ?? []).map((c) => [c.id, c]));
    const preferred = new Map((prefs ?? []).map((p) => [p.id, p]));
    return { priceMap, preferred, choose: makeChooser(priceMap, preferred), ready: !!cache && !!prefs };
  }, [cache, prefs]);
}

export interface RecipeCost {
  total: number;
  perServing: number;
  /** Ingredientes con precio en vivo vs. referencial. */
  live: number;
  ref: number;
}

/** Costo proporcional de lo que usa la receta (no de los envases completos). */
export function estimateRecipe(recipe: Recipe, servings: number, choose?: Chooser): RecipeCost {
  const factor = servings / recipe.servings;
  const refByKey = new Map<string, number>();
  for (const ing of recipe.ingredients) {
    const k = lineKey(ing);
    refByKey.set(k, (refByKey.get(k) ?? 0) + (refCost(ing, factor) ?? 0));
  }
  let total = 0, live = 0, ref = 0;
  for (const line of consolidate([{ recipe, factor }], new Set())) {
    const plans = choose ? STORES.map((s) => choose(line, s.id)).filter((p): p is PurchasePlan => !!p && !p.approx) : [];
    if (plans.length && line.needs.length) {
      total += Math.min(...plans.map((p) => p.usedCost));
      live++;
    } else {
      total += refByKey.get(line.id) ?? 0;
      if (line.needs.length) ref++;
    }
  }
  return { total, perServing: total / servings, live, ref };
}

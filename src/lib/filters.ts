import type { Recipe, UserRecipe } from '../domain/types.ts';
import { DIM_BY_ID, budgetBucket, timeBucket } from '../domain/tags.ts';
import { fold } from '../domain/ingredients.ts';

export interface FilterState {
  q: string;
  tags: string[]; // "dim:val" incl. computed dims (tiempo, dificultad, presupuesto)
  favorites: boolean;
}

/** Etiquetas efectivas: las guardadas + las calculadas. */
export function effectiveTags(r: Recipe, costPerServing?: number): string[] {
  const t = [...r.tags, `tiempo:${timeBucket(r.prepMin + r.cookMin)}`, `dificultad:${r.difficulty}`];
  if (costPerServing != null) t.push(`presupuesto:${budgetBucket(costPerServing)}`);
  return t;
}

/** Dentro de una dimensión: O. Entre dimensiones: Y. */
export function matches(
  r: Recipe,
  f: FilterState,
  opts: { user?: UserRecipe; costPerServing?: number } = {},
): boolean {
  if (f.favorites && !opts.user?.favorite) return false;
  if (f.q.trim()) {
    const hay = fold([r.name, r.description ?? '', ...r.ingredients.map((i) => i.name)].join(' '));
    const words = fold(f.q).split(' ').filter(Boolean);
    if (!words.every((w) => hay.includes(w))) return false;
  }
  if (!f.tags.length) return true;
  const eff = new Set(effectiveTags(r, opts.costPerServing));
  const byDim = new Map<string, string[]>();
  for (const t of f.tags) {
    const d = t.split(':')[0];
    byDim.set(d, [...(byDim.get(d) ?? []), t]);
  }
  for (const [, ts] of byDim) if (!ts.some((t) => eff.has(t))) return false;
  return true;
}

export function parseFilters(sp: URLSearchParams): FilterState {
  return {
    q: sp.get('q') ?? '',
    tags: (sp.get('t') ?? '').split(',').filter((t) => t.includes(':') && (DIM_BY_ID[t.split(':')[0]] || t.startsWith('propia:'))),
    favorites: sp.get('fav') === '1',
  };
}

export function filtersToParams(f: FilterState): URLSearchParams {
  const sp = new URLSearchParams();
  if (f.q) sp.set('q', f.q);
  if (f.tags.length) sp.set('t', f.tags.join(','));
  if (f.favorites) sp.set('fav', '1');
  return sp;
}

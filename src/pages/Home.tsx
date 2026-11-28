import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, Plus, Heart } from 'lucide-react';
import { useCustomTags, useRecipes, useUserMap } from '../lib/hooks.ts';
import { filtersToParams, matches, parseFilters, type FilterState } from '../lib/filters.ts';
import { SEASON_LABEL, seasonFor, tagLabel, DIM_BY_ID } from '../domain/tags.ts';
import { RecipeCard } from '../components/RecipeCard.tsx';
import { FilterSheet } from '../components/FilterSheet.tsx';
import { Chip, Empty } from '../components/ui.tsx';
import { estimateRecipe, usePriceContext } from '../lib/costing.ts';

const SEASON_EMOJI = { verano: '☀️', otono: '🍂', invierno: '❄️', primavera: '🌸' };

export function Home() {
  const recipes = useRecipes();
  const users = useUserMap();
  const custom = useCustomTags();
  const { choose } = usePriceContext();
  const [sp, setSp] = useSearchParams();
  const f = parseFilters(sp);
  const [sheet, setSheet] = useState(false);
  const season = seasonFor();
  const set = (next: Partial<FilterState>) => setSp(filtersToParams({ ...f, ...next }), { replace: true });
  const toggle = (t: string) => set({ tags: f.tags.includes(t) ? f.tags.filter((x) => x !== t) : [...f.tags, t] });

  const costs = useMemo(() => new Map(recipes.map((r) => [r.id, estimateRecipe(r, r.servings, choose).perServing])), [recipes, choose]);
  const results = recipes.filter((r) => matches(r, f, { user: users.get(r.id), costPerServing: costs.get(r.id) }));
  const seasonal = recipes.filter((r) => r.tags.includes(`estacion:${season}`));
  const filtering = !!(f.q || f.tags.length || f.favorites);

  const QUICK = [`estacion:${season}`, 'tiempo:15-30', 'tipo:postre', 'proteina:pollo', 'proteina:vacuno', 'proteina:legumbres', 'dieta:vegetariana', 'presupuesto:economico', 'ocasion:asado'];
  const extraActive = f.tags.filter((t) => !QUICK.includes(t));

  return (
    <div className="px-4">
      <header className="pt-[max(env(safe-area-inset-top),1rem)]">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-brand-800 dark:text-brand-400">Recetario</h1>
            <p className="text-sm text-stone-500">Es {SEASON_LABEL[season]} {SEASON_EMOJI[season]} · {recipes.length} recetas</p>
          </div>
          <Link to="/receta/nueva" className="btn-primary !rounded-full !p-3" aria-label="Nueva receta"><Plus size={22} /></Link>
        </div>
        <div className="relative mt-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" size={18} />
          <input
            className="input !pl-10 !pr-12"
            placeholder="Busca por nombre o ingrediente…"
            value={f.q}
            onChange={(e) => set({ q: e.target.value })}
            type="search"
            aria-label="Buscar recetas"
          />
          <button
            className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-lg p-2 text-stone-600 hover:bg-stone-100 dark:text-stone-300 dark:hover:bg-stone-800"
            onClick={() => setSheet(true)}
            aria-label="Todos los filtros"
          >
            <SlidersHorizontal size={18} />
            {f.tags.length > 0 && <span className="absolute -right-0.5 -top-0.5 rounded-full bg-brand-700 px-1.5 text-[10px] font-bold text-white">{f.tags.length}</span>}
          </button>
        </div>
      </header>

      <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
        <Chip active={f.favorites} onClick={() => set({ favorites: !f.favorites })}><Heart size={14} />Favoritas</Chip>
        {extraActive.map((t) => (
          <Chip key={t} active removable onClick={() => toggle(t)}>{chipLabel(t, custom)}</Chip>
        ))}
        {QUICK.map((t) => (
          <Chip key={t} active={f.tags.includes(t)} onClick={() => toggle(t)}>{chipLabel(t, custom)}</Chip>
        ))}
      </div>

      {!filtering && seasonal.length > 0 && (
        <section className="mt-5">
          <h2 className="mb-2 font-display text-lg font-bold">De temporada: {SEASON_LABEL[season]}</h2>
          <div className="no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 pb-2">
            {seasonal.slice(0, 12).map((r) => (
              <RecipeCard key={r.id} recipe={r} compact favorite={users.get(r.id)?.favorite} perServing={costs.get(r.id)} />
            ))}
          </div>
        </section>
      )}

      <section className="mt-5">
        <div className="mb-2 flex items-baseline justify-between">
          <h2 className="font-display text-lg font-bold">{filtering ? `${results.length} ${results.length === 1 ? 'receta' : 'recetas'}` : 'Todas las recetas'}</h2>
          {filtering && <button className="text-sm font-medium text-brand-700 dark:text-brand-400" onClick={() => setSp({}, { replace: true })}>Limpiar filtros</button>}
        </div>
        {results.length ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {results.map((r) => <RecipeCard key={r.id} recipe={r} favorite={users.get(r.id)?.favorite} perServing={costs.get(r.id)} />)}
          </div>
        ) : (
          <Empty>No hay recetas con esa combinación. Prueba quitando algún filtro.</Empty>
        )}
      </section>

      <FilterSheet open={sheet} onClose={() => setSheet(false)} selected={f.tags} onToggle={toggle} onClear={() => set({ tags: [] })} custom={custom} resultCount={results.length} />
    </div>
  );
}

function chipLabel(t: string, custom: { id: string; label: string }[]) {
  const dim = t.split(':')[0];
  const v = DIM_BY_ID[dim]?.values.find((x) => `${dim}:${x.id}` === t);
  return `${v?.emoji ? v.emoji + ' ' : ''}${tagLabel(t, custom)}`;
}

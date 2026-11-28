import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChefHat, Clock, Flame, Heart, Pencil, ShoppingCart, Trash2, Users, Check, Archive, Share2 } from 'lucide-react';
import { db, getUserRecipe, patchUserRecipe, uid } from '../db.ts';
import { RecipeImage } from '../components/RecipeImage.tsx';
import { Chip, PageHeader, Stars, Stepper } from '../components/ui.tsx';
import { fmtMin } from '../components/RecipeCard.tsx';
import { clp, formatIngredient } from '../domain/units.ts';
import { tagLabel } from '../domain/tags.ts';
import { lineKey, consolidate } from '../lib/shopping.ts';
import { useCustomTags, usePantryKeys } from '../lib/hooks.ts';
import { estimateRecipe, usePriceContext } from '../lib/costing.ts';
import { PriceComparison } from '../components/PriceComparison.tsx';
import type { RecipeIngredient } from '../domain/types.ts';

const DIFF = { facil: 'Fácil', media: 'Media', dificil: 'Difícil' };

export function RecipeDetail() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const recipe = useLiveQuery(() => db.recipes.get(id).then((r) => r ?? null), [id]);
  const user = useLiveQuery(() => getUserRecipe(id), [id]);
  const custom = useCustomTags();
  const pantry = usePantryKeys();
  const { choose } = usePriceContext();
  const [servings, setServings] = useState<number>();
  const [showPrices, setShowPrices] = useState(false);
  const [notes, setNotes] = useState<string>();

  useEffect(() => {
    if (recipe && servings == null) setServings(recipe.servings);
  }, [recipe, servings]);
  useEffect(() => {
    if (user && notes == null) setNotes(user.notes);
  }, [user, notes]);
  useEffect(() => {
    if (notes == null || !user || notes === user.notes) return;
    const t = setTimeout(() => patchUserRecipe(id, { notes }), 500);
    return () => clearTimeout(t);
  }, [notes, id, user]);

  const sv = servings ?? recipe?.servings ?? 1;
  const factor = recipe ? sv / recipe.servings : 1;
  const lines = useMemo(() => (recipe ? consolidate([{ recipe, factor }], pantry.keys) : []), [recipe, factor, pantry.keys.size]); // eslint-disable-line
  const cost = useMemo(() => (recipe ? estimateRecipe(recipe, sv, choose) : undefined), [recipe, sv, choose]);

  if (recipe === undefined) return <PageHeader title="" back />;
  if (recipe === null || !recipe) return <div className="p-8 text-center">Receta no encontrada. <Link className="text-brand-700" to="/">Volver</Link></div>;

  const groups = groupBy(recipe.ingredients);

  const addToList = async () => {
    const lists = await db.lists.orderBy('createdAt').reverse().toArray();
    const target = lists[0];
    if (target && confirm(`¿Agregar a “${target.name}”? (Cancelar = crear lista nueva)`)) {
      const others = target.recipes.filter((r) => r.recipeId !== recipe.id);
      await db.lists.put({ ...target, recipes: [...others, { recipeId: recipe.id, servings: sv }] });
      nav(`/compras/${target.id}`);
    } else {
      const listId = uid();
      await db.lists.put({ id: listId, name: `Compras ${new Date().toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })}`, createdAt: Date.now(), recipes: [{ recipeId: recipe.id, servings: sv }], extras: [], checked: {}, storeMode: 'cheapest' });
      nav(`/compras/${listId}`);
    }
  };

  const remove = async () => {
    if (!confirm(`¿Eliminar “${recipe.name}”? No se puede deshacer.`)) return;
    await db.recipes.delete(recipe.id);
    await db.userRecipes.delete(recipe.id);
    nav('/');
  };

  const share = async () => {
    const text = `*${recipe.name}* (${sv} porciones)\n\n${recipe.ingredients.map((i) => { const f = formatIngredient(i, factor); return `• ${[f.qty, f.text].filter(Boolean).join(' ')}`; }).join('\n')}\n\n${recipe.steps.map((s, n) => `${n + 1}. ${s.text}`).join('\n')}`;
    if (navigator.share) navigator.share({ title: recipe.name, text }).catch(() => {});
    else window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  return (
    <div>
      <PageHeader
        title={recipe.name}
        back
        right={
          <div className="flex">
            <button className="btn-ghost !p-2" onClick={share} aria-label="Compartir"><Share2 size={20} /></button>
            <Link to={`/receta/${recipe.id}/editar`} className="btn-ghost !p-2" aria-label="Editar"><Pencil size={20} /></Link>
          </div>
        }
      />
      <div className="px-4">
        <div className="relative overflow-hidden rounded-3xl">
          <RecipeImage recipe={recipe} big className="h-56 w-full sm:h-72" />
          <button
            onClick={() => patchUserRecipe(recipe.id, { favorite: !user?.favorite })}
            className="absolute right-3 top-3 rounded-full bg-white/90 p-2.5 shadow dark:bg-stone-900/90"
            aria-label={user?.favorite ? 'Quitar de favoritas' : 'Marcar como favorita'}
          >
            <Heart size={22} className={user?.favorite ? 'fill-rose-500 text-rose-500' : 'text-stone-600 dark:text-stone-300'} />
          </button>
        </div>
        {recipe.description && <p className="mt-3 text-stone-600 dark:text-stone-300">{recipe.description}</p>}

        <div className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
          <Meta icon={<Clock size={16} />} label="Preparación" value={fmtMin(recipe.prepMin)} />
          <Meta icon={<Flame size={16} />} label="Cocción" value={recipe.cookMin ? fmtMin(recipe.cookMin) : 'Sin cocción'} />
          <Meta icon={<ChefHat size={16} />} label="Dificultad" value={DIFF[recipe.difficulty]} />
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {recipe.tags.map((t) => (
            <Link key={t} to={`/?t=${encodeURIComponent(t)}`} className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-800 dark:bg-brand-800/20 dark:text-brand-200">{tagLabel(t, custom)}</Link>
          ))}
        </div>

        <div className="mt-4 flex gap-2">
          <Link to={`/receta/${recipe.id}/cocinar?p=${sv}`} className="btn-primary flex-1 !py-3 text-base"><ChefHat size={20} />Modo cocina</Link>
          <button className="btn-soft !py-3" onClick={addToList}><ShoppingCart size={18} />A la lista</button>
        </div>

        <section className="mt-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-bold">Ingredientes</h2>
            <div className="flex items-center gap-2 text-sm"><Users size={16} className="text-stone-500" /><Stepper value={sv} onChange={setServings} label="Porciones" /></div>
          </div>
          {sv !== recipe.servings && <p className="mt-1 text-xs text-stone-500">Cantidades recalculadas para {sv} porciones (receta original: {recipe.servings}).</p>}
          {groups.map(([g, items]) => (
            <div key={g || 'main'} className="mt-3">
              {g && <h3 className="label">{g}</h3>}
              <ul className="space-y-1.5">
                {items.map((ing, n) => {
                  const f = formatIngredient(ing, factor);
                  const inPantry = pantry.keys.has(lineKey(ing));
                  return (
                    <li key={n} className="flex items-baseline gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
                      <span><b className="tabular-nums">{f.qty}</b> {f.text}{ing.note && <span className="text-stone-500"> ({ing.note})</span>}</span>
                      {inPantry && <span className="ml-auto inline-flex shrink-0 items-center gap-1 text-[11px] text-stone-400"><Archive size={12} />despensa</span>}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </section>

        <section className="card mt-6 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold">Costo estimado</h2>
              <p className="text-xs text-stone-500">
                {cost && cost.live > 0 ? `${cost.live} ingredientes con precio real${cost.ref ? `, ${cost.ref} con precio referencial` : ''}` : 'Precios referenciales. Busca precios reales abajo.'}
              </p>
            </div>
            <div className="text-right">
              <div className="text-2xl font-extrabold tabular-nums">{clp(cost?.total)}</div>
              <div className="text-sm text-stone-500">{clp(cost?.perServing)} por porción</div>
            </div>
          </div>
          {!showPrices ? (
            <button className="btn-soft mt-3 w-full" onClick={() => setShowPrices(true)}><ShoppingCart size={16} />¿Dónde comprar? Comparar Jumbo y Líder</button>
          ) : (
            <div className="mt-3"><PriceComparison lines={lines} /></div>
          )}
        </section>

        <section className="mt-6">
          <h2 className="font-display text-xl font-bold">Preparación</h2>
          <ol className="mt-2 space-y-3">
            {recipe.steps.map((s, n) => (
              <li key={n} className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-700 text-sm font-bold text-white">{n + 1}</span>
                <div className="pt-0.5">
                  <p>{s.text}</p>
                  {s.timerMin && <span className="mt-1 inline-flex items-center gap-1 text-xs text-brand-700 dark:text-brand-400"><Clock size={12} />{fmtMin(s.timerMin)}</span>}
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section className="card mt-6 space-y-3 p-4">
          <h2 className="font-display text-lg font-bold">Mis notas</h2>
          <div className="flex items-center justify-between">
            <span className="text-sm text-stone-500">Mi calificación</span>
            <Stars value={user?.rating ?? 0} onChange={(rating) => patchUserRecipe(recipe.id, { rating })} />
          </div>
          <textarea className="input min-h-24" placeholder="Ej: usé menos azúcar, quedó perfecto con 45 min de horno…" value={notes ?? ''} onChange={(e) => setNotes(e.target.value)} aria-label="Notas personales" />
          <button className="btn-soft w-full" onClick={() => patchUserRecipe(recipe.id, { cooked: [{ date: Date.now(), servings: sv }, ...(user?.cooked ?? [])] })}>
            <Check size={16} />¡Lo cociné hoy!
          </button>
          {!!user?.cooked.length && (
            <div>
              <h3 className="label">Historial ({user.cooked.length} {user.cooked.length === 1 ? 'vez' : 'veces'})</h3>
              <div className="flex flex-wrap gap-1.5">
                {user.cooked.slice(0, 12).map((c, n) => (
                  <Chip key={n}>{new Date(c.date).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' })} · {c.servings} p.</Chip>
                ))}
              </div>
            </div>
          )}
        </section>

        <button className="btn-ghost mt-6 w-full text-rose-600" onClick={remove}><Trash2 size={16} />Eliminar receta</button>
      </div>
    </div>
  );
}

function Meta({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="card px-2 py-2.5">
      <div className="flex items-center justify-center gap-1 text-stone-500">{icon}<span className="text-[11px]">{label}</span></div>
      <div className="font-semibold">{value}</div>
    </div>
  );
}

function groupBy(ings: RecipeIngredient[]): [string, RecipeIngredient[]][] {
  const m = new Map<string, RecipeIngredient[]>();
  for (const i of ings) m.set(i.group ?? '', [...(m.get(i.group ?? '') ?? []), i]);
  return [...m.entries()];
}

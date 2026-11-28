import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, Share2, X, Check, Archive, ExternalLink } from 'lucide-react';
import { db } from '../db.ts';
import type { ShoppingList, StoreId, RecipeIngredient } from '../domain/types.ts';
import { PageHeader, Stepper, Empty } from '../components/ui.tsx';
import { RecipePicker } from '../components/RecipePicker.tsx';
import { PriceComparison } from '../components/PriceComparison.tsx';
import { usePantryKeys } from '../lib/hooks.ts';
import { usePriceContext } from '../lib/costing.ts';
import { compare, consolidate, fmtNeed, STORES, type LineQuote } from '../lib/shopping.ts';
import { SECTION_LABEL, SECTION_ORDER } from '../domain/ingredients.ts';
import { clp } from '../domain/units.ts';
import { parseIngredientLine } from '../domain/parseIngredient.ts';
import { FALLBACK_URL } from '../lib/prices.ts';

type Mode = ShoppingList['storeMode'];

export function ListDetail() {
  const { id = '' } = useParams();
  const list = useLiveQuery(() => db.lists.get(id), [id]);
  const recipes = useLiveQuery(() => db.recipes.toArray(), []) ?? [];
  const pantry = usePantryKeys();
  const { choose } = usePriceContext();
  const [tab, setTab] = useState<'lista' | 'precios'>('lista');
  const [picking, setPicking] = useState(false);
  const [extra, setExtra] = useState('');
  const byId = new Map(recipes.map((r) => [r.id, r]));

  const lines = useMemo(() => {
    if (!list) return [];
    const items = list.recipes.map((x) => ({ recipe: byId.get(x.recipeId)!, factor: x.servings / (byId.get(x.recipeId)?.servings ?? 1) })).filter((x) => x.recipe);
    return consolidate(items, pantry.keys, list.extras as RecipeIngredient[]);
  }, [list, recipes, pantry.keys.size]); // eslint-disable-line
  const cmp = useMemo(() => compare(lines, choose), [lines, choose]);

  if (!list) return <PageHeader title="" back="/compras" />;
  const save = (p: Partial<ShoppingList>) => db.lists.put({ ...list, ...p });
  const mode = list.storeMode;

  const storeOf = (q: LineQuote): StoreId | 'sin' => {
    if (mode === 'cheapest') return q.cheapest ?? 'sin';
    return q.byStore[mode] ? mode : 'sin';
  };
  const groups = new Map<string, Map<string, LineQuote[]>>();
  for (const q of cmp.quotes) {
    const s = storeOf(q);
    const sec = groups.get(s) ?? new Map();
    sec.set(q.line.section, [...(sec.get(q.line.section) ?? []), q]);
    groups.set(s, sec);
  }
  const storeOrder: (StoreId | 'sin')[] = [...STORES.map((s) => s.id), 'sin'];
  const pantryLines = lines.filter((l) => l.inPantry);
  const toggle = (lid: string) => save({ checked: { ...list.checked, [lid]: !list.checked[lid] } });
  const pending = cmp.quotes.filter((q) => !list.checked[q.line.id]).length;

  const shareText = () => {
    const out: string[] = [`🛒 *${list.name}*`];
    for (const s of storeOrder) {
      const sec = groups.get(s);
      if (!sec) continue;
      out.push('', `*${s === 'sin' ? 'Sin precio' : STORES.find((x) => x.id === s)!.name}*`);
      for (const k of SECTION_ORDER) for (const q of sec.get(k) ?? []) {
        const plan = s !== 'sin' ? q.byStore[s] : undefined;
        out.push(`${list.checked[q.line.id] ? '✅' : '▫️'} ${q.line.label} — ${q.line.needs.map(fmtNeed).join(' + ') || 'al gusto'}${plan ? ` (${plan.packs}× ${plan.product.name}, ${clp(plan.realCost)})` : ''}`);
      }
    }
    if (pantryLines.length) out.push('', `_Ya en despensa: ${pantryLines.map((l) => l.label).join(', ')}_`);
    return out.join('\n');
  };
  const share = () => window.open(`https://wa.me/?text=${encodeURIComponent(shareText())}`, '_blank');

  return (
    <div>
      <PageHeader title={list.name} back="/compras" subtitle={`${pending} por comprar · ${list.recipes.length} recetas`}
        right={<button className="btn-soft !px-3" onClick={share} aria-label="Compartir por WhatsApp"><Share2 size={18} />WhatsApp</button>} />
      <div className="px-4">
        <input className="input mb-3 font-semibold" value={list.name} onChange={(e) => save({ name: e.target.value })} aria-label="Nombre de la lista" />
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-2">
          {list.recipes.map((x) => {
            const r = byId.get(x.recipeId);
            if (!r) return null;
            return (
              <div key={x.recipeId} className="card flex shrink-0 items-center gap-2 py-1.5 pl-3 pr-1">
                <span className="max-w-36 truncate text-sm font-medium">{r.emoji} {r.name}</span>
                <Stepper value={x.servings} onChange={(n) => save({ recipes: list.recipes.map((y) => (y.recipeId === x.recipeId ? { ...y, servings: n } : y)) })} label="Porciones" />
                <button className="p-1.5 text-stone-400" onClick={() => save({ recipes: list.recipes.filter((y) => y.recipeId !== x.recipeId) })} aria-label={`Quitar ${r.name}`}><X size={16} /></button>
              </div>
            );
          })}
          <button className="btn-soft shrink-0" onClick={() => setPicking(true)}><Plus size={16} />Recetas</button>
        </div>

        <div className="mt-2 grid grid-cols-2 rounded-xl bg-stone-200/60 p-1 text-sm font-semibold dark:bg-stone-800">
          {(['lista', 'precios'] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`rounded-lg py-2 ${tab === t ? 'bg-white shadow-sm dark:bg-stone-950' : 'text-stone-500'}`}>{t === 'lista' ? 'Lista' : 'Precios y comparación'}</button>
          ))}
        </div>

        {tab === 'precios' ? (
          <div className="mt-4"><PriceComparison lines={lines} /></div>
        ) : (
          <div className="mt-4">
            <div className="flex items-center gap-2 text-sm">
              <span className="text-stone-500">Agrupar por:</span>
              <select className="input !w-auto !py-1.5 text-sm" value={mode} onChange={(e) => save({ storeMode: e.target.value as Mode })}>
                <option value="cheapest">Más barato (combinado)</option>
                {STORES.map((s) => <option key={s.id} value={s.id}>Todo en {s.name}</option>)}
              </select>
            </div>
            {!cmp.quotes.length && <div className="mt-4"><Empty>Agrega recetas o productos para armar la lista.</Empty></div>}
            {storeOrder.map((s) => {
              const sec = groups.get(s);
              if (!sec) return null;
              const st = STORES.find((x) => x.id === s);
              const subtotal = [...sec.values()].flat().reduce((a, q) => a + (s !== 'sin' ? q.byStore[s]?.realCost ?? 0 : 0), 0);
              return (
                <section key={s} className="mt-5">
                  <div className="flex items-baseline justify-between">
                    <h2 className="font-display text-lg font-bold" style={{ color: st?.color }}>{st ? st.name : 'Sin precio todavía'}</h2>
                    {st && <span className="text-sm font-semibold tabular-nums">{clp(subtotal)}</span>}
                  </div>
                  {!st && <p className="text-xs text-stone-500">Ve a “Precios y comparación” para buscarlos, o compra donde prefieras.</p>}
                  {SECTION_ORDER.filter((k) => sec.has(k)).map((k) => (
                    <div key={k} className="mt-2">
                      <h3 className="label">{SECTION_LABEL[k]}</h3>
                      <ul className="card divide-y divide-stone-100 dark:divide-stone-800">
                        {sec.get(k)!.map((q) => {
                          const plan = st ? q.byStore[st.id] : undefined;
                          const done = !!list.checked[q.line.id];
                          return (
                            <li key={q.line.id} className="flex items-center gap-3 px-3 py-2.5">
                              <button onClick={() => toggle(q.line.id)} className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 ${done ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-stone-300 dark:border-stone-600'}`} aria-label={done ? 'Desmarcar' : 'Marcar como comprado'}>
                                {done && <Check size={16} />}
                              </button>
                              <div className={`min-w-0 flex-1 ${done ? 'text-stone-400 line-through' : ''}`}>
                                <div className="font-medium">{q.line.label} <span className="font-normal text-stone-500">· {q.line.needs.map(fmtNeed).join(' + ') || 'al gusto'}</span></div>
                                {plan && <div className="truncate text-xs text-stone-500">{plan.packs}× {plan.product.name}</div>}
                                {!plan && (
                                  <div className="flex gap-3 text-xs">
                                    {STORES.map((x) => <a key={x.id} href={FALLBACK_URL[x.id](q.line.term)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-brand-700 dark:text-brand-400">{x.name}<ExternalLink size={10} /></a>)}
                                  </div>
                                )}
                              </div>
                              {plan && <span className="shrink-0 text-sm font-semibold tabular-nums">{clp(plan.realCost)}</span>}
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </section>
              );
            })}

            <form className="mt-5 flex gap-2" onSubmit={(e) => {
              e.preventDefault();
              const p = parseIngredientLine(extra);
              if (p) save({ extras: [...list.extras, { name: p.name, qty: p.qty, unit: p.unit }] });
              setExtra('');
            }}>
              <input className="input" placeholder="Agregar otro producto (ej: 2 kg de papas)" value={extra} onChange={(e) => setExtra(e.target.value)} />
              <button className="btn-soft"><Plus size={16} /></button>
            </form>
            {list.extras.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {list.extras.map((x, n) => (
                  <button key={n} className="rounded-full bg-stone-100 px-2.5 py-1 text-xs dark:bg-stone-800" onClick={() => save({ extras: list.extras.filter((_, i) => i !== n) })}>{x.name} ✕</button>
                ))}
              </div>
            )}
            {pantryLines.length > 0 && (
              <p className="mt-4 flex items-start gap-1.5 text-xs text-stone-500"><Archive size={14} className="shrink-0" />No incluidos porque están en tu despensa: {pantryLines.map((l) => l.label).join(', ')}.</p>
            )}
          </div>
        )}
      </div>
      {picking && (
        <RecipePicker open initial={list.recipes} onClose={() => setPicking(false)} onDone={(sel) => { save({ recipes: sel }); setPicking(false); }} />
      )}
    </div>
  );
}

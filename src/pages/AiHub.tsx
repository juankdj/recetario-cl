import { useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Refrigerator, Import, Replace, CalendarDays, Link2, FileText, Camera, Loader2, ShoppingCart, ChevronDown } from 'lucide-react';
import { useRecipes, usePantryKeys, useUserMap } from '../lib/hooks.ts';
import { INGREDIENTS, ingredientKeyFor, matchIngredient } from '../domain/ingredients.ts';
import { SEASON_LABEL, seasonFor } from '../domain/tags.ts';
import { PageHeader, Chip, Stepper } from '../components/ui.tsx';
import { RecipeImage } from '../components/RecipeImage.tsx';
import { callAi, importedToDraft, type ImportedRecipe, type PlanResult, type SubstituteResult } from '../lib/ai.ts';
import { compressImage } from '../lib/image.ts';
import { DRAFT_KEY } from './RecipeEdit.tsx';
import { estimateRecipe, usePriceContext } from '../lib/costing.ts';
import { db, uid } from '../db.ts';
import { clp } from '../domain/units.ts';
import { useSyncState } from '../sync/manager.ts';

export function AiHub() {
  const sync = useSyncState();
  return (
    <div>
      <PageHeader title="Asistente" />
      <div className="space-y-4 px-4 pb-6">
        {!sync.email && (
          <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-900/20 dark:text-amber-200">
            Las funciones con IA necesitan que inicies sesión en <Link to="/ajustes" className="font-semibold underline">Ajustes</Link>. “¿Qué cocino con lo que tengo?” funciona igual sin sesión.
          </p>
        )}
        <Section icon={<Import size={20} />} title="Importar receta" subtitle="Desde un link, un texto pegado o la foto de un recetario" defaultOpen>
          <ImportRecipe />
        </Section>
        <Section icon={<CalendarDays size={20} />} title="Menú de la semana" subtitle="Según la estación, tu presupuesto y variando proteínas">
          <WeekPlan />
        </Section>
        <Section icon={<Replace size={20} />} title="Sustitutos" subtitle="Para ingredientes caros o difíciles de encontrar">
          <SubstitutesBox />
        </Section>
        <Section icon={<Refrigerator size={20} />} title="¿Qué cocino con lo que tengo?" subtitle="Busca entre tus recetas (sin IA)">
          <WhatCanICook />
        </Section>
        <p className="text-xs text-stone-500">El asistente usa Claude. Revisa siempre lo que propone antes de guardarlo.</p>
      </div>
    </div>
  );
}

function Section({ icon, title, subtitle, children, defaultOpen }: { icon: ReactNode; title: string; subtitle: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(!!defaultOpen);
  return (
    <section className="card">
      <button className="flex w-full items-center gap-3 p-4 text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="rounded-xl bg-brand-100 p-2 text-brand-800 dark:bg-brand-800/30 dark:text-brand-200">{icon}</span>
        <span className="min-w-0 flex-1">
          <span className="block font-display font-bold">{title}</span>
          <span className="block text-xs text-stone-500">{subtitle}</span>
        </span>
        <ChevronDown size={18} className={`text-stone-400 transition ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div className="border-t border-stone-100 p-4 dark:border-stone-800">{children}</div>}
    </section>
  );
}

function useTask() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const run = async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    setBusy(true);
    setError(undefined);
    try { return await fn(); } catch (e) { setError((e as Error).message); return undefined; } finally { setBusy(false); }
  };
  return { busy, error, run };
}

const Working = ({ text }: { text: string }) => (
  <p className="flex items-center gap-2 text-sm text-stone-500"><Loader2 size={16} className="animate-spin" />{text}</p>
);
const ErrorMsg = ({ text }: { text?: string }) => (text ? <p className="text-sm text-rose-600">{text}</p> : null);

// ───────────── Importar ─────────────

function ImportRecipe() {
  const nav = useNavigate();
  const [mode, setMode] = useState<'url' | 'text' | 'image'>('url');
  const [url, setUrl] = useState('');
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<string>();
  const t = useTask();

  const go = (input: unknown) =>
    t.run(async () => {
      setProblem(undefined);
      const r = await callAi<ImportedRecipe>('import', input);
      if (!r.isRecipe) { setProblem(r.problem ?? 'No encontré una receta en ese contenido.'); return; }
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ ...importedToDraft(r.recipe), source: mode === 'url' ? url.trim() : undefined }));
      nav('/receta/nueva');
    });

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-stone-200/60 p-1 text-sm font-semibold dark:bg-stone-800">
        {([['url', 'Link', Link2], ['text', 'Texto', FileText], ['image', 'Foto', Camera]] as const).map(([m, l, I]) => (
          <button key={m} onClick={() => setMode(m)} className={`flex items-center justify-center gap-1 rounded-lg py-2 ${mode === m ? 'bg-white shadow-sm dark:bg-stone-950' : 'text-stone-500'}`}><I size={15} />{l}</button>
        ))}
      </div>
      {mode === 'url' && (
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); go({ kind: 'url', url }); }}>
          <input className="input" type="url" inputMode="url" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} required aria-label="Link de la receta" />
          <button className="btn-primary w-full" disabled={t.busy}>Importar</button>
        </form>
      )}
      {mode === 'text' && (
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); go({ kind: 'text', text }); }}>
          <textarea className="input min-h-40" placeholder="Pega aquí la receta (de un mensaje, un PDF, una página…)" value={text} onChange={(e) => setText(e.target.value)} required aria-label="Texto de la receta" />
          <button className="btn-primary w-full" disabled={t.busy}>Importar</button>
        </form>
      )}
      {mode === 'image' && (
        <label className={`btn-primary w-full cursor-pointer ${t.busy ? 'pointer-events-none opacity-50' : ''}`}>
          <Camera size={18} />Tomar o elegir foto
          <input type="file" accept="image/*" className="sr-only" disabled={t.busy} onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            const dataUrl = await compressImage(f, 1600, 0.85);
            go({ kind: 'image', mediaType: 'image/jpeg', data: dataUrl.split(',')[1] });
          }} />
        </label>
      )}
      {t.busy && <Working text="Leyendo la receta… puede tardar hasta un minuto." />}
      <ErrorMsg text={t.error ?? problem} />
      <p className="text-xs text-stone-500">La receta se abre en el editor para que la revises antes de guardarla.</p>
    </div>
  );
}

// ───────────── Menú semanal ─────────────

function WeekPlan() {
  const recipes = useRecipes();
  const users = useUserMap();
  const { choose } = usePriceContext();
  const nav = useNavigate();
  const [days, setDays] = useState(7);
  const [servings, setServings] = useState(4);
  const [budget, setBudget] = useState<'economico' | 'medio' | 'libre'>('medio');
  const [prefs, setPrefs] = useState('');
  const [plan, setPlan] = useState<PlanResult>();
  const t = useTask();
  const season = seasonFor();
  const byId = new Map(recipes.map((r) => [r.id, r]));

  const make = () => t.run(async () => {
    const weekAgo = Date.now() - 7 * 86400_000;
    const candidates = recipes.filter((r) => !r.tags.includes('tipo:postre') && !r.tags.includes('tipo:bebida'));
    const res = await callAi<PlanResult>('plan', {
      days, servings, budget, season: SEASON_LABEL[season], preferences: prefs.trim() || undefined,
      recentlyCooked: recipes.filter((r) => users.get(r.id)?.cooked.some((c) => c.date > weekAgo)).map((r) => r.name),
      recipes: candidates.map((r) => ({
        id: r.id, name: r.name, tags: r.tags, minutes: r.prepMin + r.cookMin,
        costPerServing: Math.round(estimateRecipe(r, r.servings, choose).perServing),
      })),
    });
    setPlan(res);
  });

  const createList = async () => {
    if (!plan) return;
    const counts = new Map<string, number>();
    for (const d of plan.days) counts.set(d.recipeId, (counts.get(d.recipeId) ?? 0) + servings);
    const id = uid();
    await db.lists.put({
      id, name: `Menú del ${new Date().toLocaleDateString('es-CL', { day: 'numeric', month: 'long' })}`,
      createdAt: Date.now(), recipes: [...counts].map(([recipeId, s]) => ({ recipeId, servings: s })),
      extras: [], checked: {}, storeMode: 'cheapest',
    });
    nav(`/compras/${id}`);
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="days">Días</label>
          <select id="days" className="input" value={days} onChange={(e) => setDays(Number(e.target.value))}>
            {[3, 5, 7].map((n) => <option key={n} value={n}>{n} días</option>)}
          </select>
        </div>
        <div>
          <span className="label">Porciones</span>
          <Stepper value={servings} onChange={setServings} label="Porciones" />
        </div>
      </div>
      <div>
        <span className="label">Presupuesto</span>
        <div className="flex gap-2">
          {([['economico', 'Económico'], ['medio', 'Medio'], ['libre', 'Sin límite']] as const).map(([v, l]) => (
            <Chip key={v} active={budget === v} onClick={() => setBudget(v)}>{l}</Chip>
          ))}
        </div>
      </div>
      <div>
        <label className="label" htmlFor="prefs">Preferencias (opcional)</label>
        <input id="prefs" className="input" placeholder="Ej: nada de cerdo, 2 días vegetarianos, rápido de lunes a viernes" value={prefs} onChange={(e) => setPrefs(e.target.value)} />
      </div>
      <button className="btn-primary w-full" disabled={t.busy} onClick={make}>{plan ? 'Armar otro menú' : 'Armar menú'}</button>
      {t.busy && <Working text="Armando el menú…" />}
      <ErrorMsg text={t.error} />
      {plan && !t.busy && (
        <div className="space-y-2">
          <p className="text-sm text-stone-600 dark:text-stone-300">{plan.summary}</p>
          <ul className="space-y-2">
            {plan.days.map((d, n) => {
              const r = byId.get(d.recipeId);
              if (!r) return null;
              return (
                <li key={n}>
                  <Link to={`/receta/${r.id}`} className="flex items-center gap-3 rounded-xl p-2 ring-1 ring-stone-200 dark:ring-stone-800">
                    <RecipeImage recipe={r} className="h-12 w-12 shrink-0 rounded-lg [&>span]:!text-2xl" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold uppercase text-brand-700 dark:text-brand-400">{d.day}</div>
                      <div className="font-medium">{r.name} <span className="text-xs font-normal text-stone-500">~{clp(estimateRecipe(r, r.servings, choose).perServing)}/porción</span></div>
                      <div className="text-xs text-stone-500">{d.reason}</div>
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
          <button className="btn-soft w-full" onClick={createList}><ShoppingCart size={16} />Crear lista de compras con este menú</button>
        </div>
      )}
    </div>
  );
}

// ───────────── Sustitutos ─────────────

function SubstitutesBox() {
  const [ingredient, setIngredient] = useState('');
  const [reason, setReason] = useState('');
  const [res, setRes] = useState<SubstituteResult>();
  const t = useTask();
  return (
    <div className="space-y-3">
      <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); t.run(async () => setRes(await callAi<SubstituteResult>('substitutes', { ingredient, reason }))); }}>
        <input className="input" placeholder="Ingrediente (ej: crème fraîche, azafrán, ricotta)" value={ingredient} onChange={(e) => setIngredient(e.target.value)} required aria-label="Ingrediente" />
        <input className="input" placeholder="Motivo o receta (opcional): ej. muy caro, para un kuchen" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Motivo" />
        <button className="btn-primary w-full" disabled={t.busy}>Buscar sustitutos</button>
      </form>
      {t.busy && <Working text="Pensando alternativas…" />}
      <ErrorMsg text={t.error} />
      {res && !t.busy && (
        <ul className="space-y-2">
          {res.substitutes.map((s, n) => (
            <li key={n} className="rounded-xl p-3 ring-1 ring-stone-200 dark:ring-stone-800">
              <div className="font-semibold">{s.name}</div>
              <div className="text-sm"><b>Cuánto:</b> {s.howMuch}</div>
              <div className="text-sm text-stone-600 dark:text-stone-300">{s.notes}</div>
              <div className="text-xs text-stone-500">🛒 {s.whereToBuy}</div>
            </li>
          ))}
          {res.tip && <li className="text-sm text-stone-600 dark:text-stone-300">💡 {res.tip}</li>}
        </ul>
      )}
    </div>
  );
}

// ───────────── Qué cocino (sin IA) ─────────────

function WhatCanICook() {
  const recipes = useRecipes();
  const pantry = usePantryKeys();
  const [have, setHave] = useState<string[]>([]);
  const [text, setText] = useState('');

  const add = (t: string) => {
    const k = matchIngredient(t)?.key;
    if (k && !have.includes(k)) setHave([...have, k]);
    setText('');
  };

  const ranked = useMemo(() => {
    if (!have.length) return [];
    const owned = new Set([...have, ...pantry.keys]);
    return recipes
      .map((r) => {
        const keys = [...new Set(r.ingredients.filter((i) => i.unit !== 'al_gusto').map(ingredientKeyFor))].filter((k) => k !== 'agua');
        const missing = keys.filter((k) => !owned.has(k));
        const usesMine = keys.filter((k) => have.includes(k)).length;
        return { r, missing, usesMine };
      })
      .filter((x) => x.usesMine > 0)
      .sort((a, b) => a.missing.length - b.missing.length || b.usesMine - a.usesMine)
      .slice(0, 12);
  }, [have, recipes, pantry.keys.size]); // eslint-disable-line

  const label = (k: string) => INGREDIENTS.find((i) => i.key === k)?.label ?? k.replace(/^x:/, '');

  return (
    <div>
      <p className="text-sm text-stone-500">Agrega lo que tienes en el refri; tu despensa se considera automáticamente.</p>
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); add(text); }}>
        <input className="input" list="have-list" placeholder="Ej: zapallo, pollo, choclo…" value={text} onChange={(e) => setText(e.target.value)} />
        <datalist id="have-list">{INGREDIENTS.map((i) => <option key={i.key} value={i.label} />)}</datalist>
        <button className="btn-primary">Agregar</button>
      </form>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {have.map((k) => <Chip key={k} active removable onClick={() => setHave(have.filter((x) => x !== k))}>{label(k)}</Chip>)}
      </div>
      <ul className="mt-3 space-y-2">
        {ranked.map(({ r, missing }) => (
          <li key={r.id}>
            <Link to={`/receta/${r.id}`} className="flex items-center gap-3 rounded-xl p-2 ring-1 ring-stone-200 dark:ring-stone-800">
              <RecipeImage recipe={r} className="h-12 w-12 shrink-0 rounded-lg [&>span]:!text-2xl" />
              <div className="min-w-0">
                <div className="font-medium">{r.name}</div>
                <div className={`text-xs ${missing.length ? 'text-stone-500' : 'font-semibold text-emerald-600'}`}>
                  {missing.length ? `Te falta: ${missing.map(label).join(', ')}` : '¡Tienes todo!'}
                </div>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

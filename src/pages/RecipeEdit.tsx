import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Camera, Plus, Trash2, Wand2, ArrowUp, ArrowDown, ClipboardPaste, Sparkles, Loader2 } from 'lucide-react';
import { callAi, recipeForAi } from '../lib/ai.ts';
import { db, uid } from '../db.ts';
import type { Recipe, RecipeIngredient, Step, Unit } from '../domain/types.ts';
import { DIMENSIONS } from '../domain/tags.ts';
import { UNITS, UNIT_LABEL } from '../domain/units.ts';
import { matchIngredient } from '../domain/ingredients.ts';
import { parseIngredientLine } from '../domain/parseIngredient.ts';
import { suggestTags } from '../domain/autotag.ts';
import { useCustomTags } from '../lib/hooks.ts';
import { Chip, PageHeader, Sheet } from '../components/ui.tsx';
import { compressImage } from '../lib/image.ts';

const EMPTY: Recipe = {
  id: '', name: '', description: '', servings: 4, prepMin: 15, cookMin: 30, difficulty: 'facil',
  tags: [], ingredients: [{ name: '', qty: undefined, unit: 'g' }], steps: [{ text: '' }], createdAt: 0, updatedAt: 0, emoji: '🍽️',
};

/** Borrador que otras pantallas (importar con IA) pueden dejar listo para editar. */
export const DRAFT_KEY = 'recipeDraft';

export function RecipeEdit() {
  const { id } = useParams();
  const nav = useNavigate();
  const custom = useCustomTags();
  const [r, setR] = useState<Recipe | null>(id ? null : EMPTY);
  const [paste, setPaste] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [newTag, setNewTag] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMsg, setAiMsg] = useState<string>();

  useEffect(() => {
    if (id) db.recipes.get(id).then((x) => setR(x ?? EMPTY));
    else {
      try {
        const d = sessionStorage.getItem(DRAFT_KEY);
        if (d) { setR({ ...EMPTY, ...JSON.parse(d) }); sessionStorage.removeItem(DRAFT_KEY); }
      } catch { /* sin borrador */ }
    }
  }, [id]);

  if (!r) return <PageHeader title="Cargando…" back />;
  const up = (p: Partial<Recipe>) => setR({ ...r, ...p });
  const setIng = (n: number, p: Partial<RecipeIngredient>) => up({ ingredients: r.ingredients.map((x, i) => (i === n ? { ...x, ...p } : x)) });
  const setStep = (n: number, p: Partial<Step>) => up({ steps: r.steps.map((x, i) => (i === n ? { ...x, ...p } : x)) });
  const toggleTag = (t: string) => up({ tags: r.tags.includes(t) ? r.tags.filter((x) => x !== t) : [...r.tags, t] });
  const move = <T,>(arr: T[], n: number, d: number) => {
    const a = [...arr];
    const [x] = a.splice(n, 1);
    a.splice(Math.max(0, Math.min(a.length, n + d)), 0, x);
    return a;
  };

  const save = async () => {
    if (!r.name.trim()) return alert('Ponle un nombre a la receta');
    const now = Date.now();
    const clean: Recipe = {
      ...r,
      id: r.id || uid(),
      name: r.name.trim(),
      ingredients: r.ingredients.filter((i) => i.name.trim()).map((i) => ({ ...i, name: i.name.trim(), key: i.key ?? matchIngredient(i.name)?.key })),
      steps: r.steps.filter((s) => s.text.trim()),
      createdAt: r.createdAt || now,
      updatedAt: now,
    };
    await db.recipes.put(clean);
    nav(`/receta/${clean.id}`, { replace: true });
  };

  const autoTag = () => {
    const s = suggestTags(r);
    const dimsWithManual = new Set(r.tags.map((t) => t.split(':')[0]));
    up({ tags: [...new Set([...r.tags, ...s.filter((t) => !dimsWithManual.has(t.split(':')[0]) || t.startsWith('dieta:') || t.startsWith('metodo:'))])] });
  };

  const aiTag = async () => {
    if (!r.name.trim() || !r.ingredients.some((i) => i.name.trim())) return setAiMsg('Primero escribe el nombre y los ingredientes.');
    setAiBusy(true);
    setAiMsg(undefined);
    try {
      const res = await callAi<{ tags: string[] }>('classify', recipeForAi(r));
      const custom = r.tags.filter((t) => t.startsWith('propia:'));
      setR((cur) => (cur ? { ...cur, tags: [...new Set([...custom, ...res.tags])] } : cur));
      setAiMsg(`Listo: ${res.tags.length} etiquetas sugeridas. Revísalas abajo.`);
    } catch (e) {
      setAiMsg((e as Error).message);
    } finally {
      setAiBusy(false);
    }
  };

  const addCustomTag = async () => {
    const label = newTag.trim();
    if (!label) return;
    const tid = label.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-');
    await db.customTags.put({ id: tid, label });
    setNewTag('');
    if (!r.tags.includes(`propia:${tid}`)) up({ tags: [...r.tags, `propia:${tid}`] });
  };

  const isDessert = r.tags.includes('tipo:postre');

  return (
    <div>
      <PageHeader title={id ? 'Editar receta' : 'Nueva receta'} back right={<button className="btn-primary" onClick={save}>Guardar</button>} />
      <div className="space-y-5 px-4 pb-8">
        <label className="relative block cursor-pointer overflow-hidden rounded-2xl bg-stone-100 dark:bg-stone-900">
          {r.image ? <img src={r.image} alt="" className="h-44 w-full object-cover" /> : (
            <div className="flex h-44 flex-col items-center justify-center gap-1 text-stone-500"><Camera size={28} /><span className="text-sm">Agregar foto</span></div>
          )}
          <input type="file" accept="image/*" className="sr-only" onChange={async (e) => { const f = e.target.files?.[0]; if (f) up({ image: await compressImage(f) }); }} />
          {r.image && <button type="button" className="absolute right-2 top-2 rounded-full bg-black/60 p-2 text-white" onClick={(e) => { e.preventDefault(); up({ image: undefined }); }} aria-label="Quitar foto"><Trash2 size={16} /></button>}
        </label>

        <div className="flex gap-2">
          <div className="w-20">
            <label className="label" htmlFor="emoji">Ícono</label>
            <input id="emoji" className="input text-center text-2xl" value={r.emoji ?? ''} onChange={(e) => up({ emoji: e.target.value })} maxLength={4} />
          </div>
          <div className="flex-1">
            <label className="label" htmlFor="name">Nombre</label>
            <input id="name" className="input" value={r.name} onChange={(e) => up({ name: e.target.value })} placeholder="Ej: Porotos con riendas" />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="desc">Descripción</label>
          <textarea id="desc" className="input" rows={2} value={r.description ?? ''} onChange={(e) => up({ description: e.target.value })} />
        </div>
        <div className="grid grid-cols-4 gap-2">
          <Num label="Porciones" value={r.servings} onChange={(servings) => up({ servings: Math.max(1, servings) })} />
          <Num label="Prep. (min)" value={r.prepMin} onChange={(prepMin) => up({ prepMin })} />
          <Num label="Cocción (min)" value={r.cookMin} onChange={(cookMin) => up({ cookMin })} />
          <div>
            <label className="label" htmlFor="diff">Dificultad</label>
            <select id="diff" className="input !px-2" value={r.difficulty} onChange={(e) => up({ difficulty: e.target.value as Recipe['difficulty'] })}>
              <option value="facil">Fácil</option><option value="media">Media</option><option value="dificil">Difícil</option>
            </select>
          </div>
        </div>

        <section>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Ingredientes</h2>
            <button className="btn-ghost !px-2 !py-1.5" onClick={() => setPaste(true)}><ClipboardPaste size={16} />Pegar lista</button>
          </div>
          <div className="space-y-2">
            {r.ingredients.map((ing, n) => (
              <div key={n} className="flex items-center gap-1.5">
                <input className="input !w-16 !px-2 text-center" inputMode="decimal" placeholder="Cant." value={ing.qty ?? ''} aria-label="Cantidad"
                  onChange={(e) => { const v = e.target.value.replace(',', '.'); setIng(n, { qty: v === '' ? undefined : Number(v) }); }} />
                <select className="input !w-28 !px-1.5 text-sm" value={ing.unit} onChange={(e) => setIng(n, { unit: e.target.value as Unit })} aria-label="Unidad">
                  {UNITS.map((u) => <option key={u} value={u}>{u === 'un' ? 'unidad' : UNIT_LABEL[u][1]}</option>)}
                </select>
                <input className="input min-w-0 flex-1" placeholder="Ingrediente" value={ing.name} aria-label="Ingrediente"
                  onChange={(e) => setIng(n, { name: e.target.value, key: matchIngredient(e.target.value)?.key })} />
                <button className="btn-ghost !p-2" onClick={() => up({ ingredients: r.ingredients.filter((_, i) => i !== n) })} aria-label="Quitar ingrediente"><Trash2 size={16} /></button>
              </div>
            ))}
          </div>
          <button className="btn-soft mt-2" onClick={() => up({ ingredients: [...r.ingredients, { name: '', unit: 'g' }] })}><Plus size={16} />Ingrediente</button>
        </section>

        <section>
          <h2 className="mb-2 font-display text-lg font-bold">Pasos</h2>
          <div className="space-y-2">
            {r.steps.map((st, n) => (
              <div key={n} className="flex gap-2">
                <span className="mt-2.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-700 text-xs font-bold text-white">{n + 1}</span>
                <div className="flex-1 space-y-1">
                  <textarea className="input" rows={2} value={st.text} onChange={(e) => setStep(n, { text: e.target.value })} aria-label={`Paso ${n + 1}`} />
                  <div className="flex items-center gap-1 text-sm">
                    <span className="text-stone-500">⏱</span>
                    <input className="input !w-20 !py-1.5 text-sm" inputMode="numeric" placeholder="min" value={st.timerMin ?? ''} onChange={(e) => setStep(n, { timerMin: e.target.value ? Number(e.target.value) : undefined })} aria-label="Minutos del temporizador" />
                    <span className="text-xs text-stone-500">temporizador</span>
                    <div className="ml-auto flex">
                      <button className="btn-ghost !p-1.5" onClick={() => up({ steps: move(r.steps, n, -1) })} aria-label="Subir"><ArrowUp size={16} /></button>
                      <button className="btn-ghost !p-1.5" onClick={() => up({ steps: move(r.steps, n, 1) })} aria-label="Bajar"><ArrowDown size={16} /></button>
                      <button className="btn-ghost !p-1.5" onClick={() => up({ steps: r.steps.filter((_, i) => i !== n) })} aria-label="Quitar paso"><Trash2 size={16} /></button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <button className="btn-soft mt-2" onClick={() => up({ steps: [...r.steps, { text: '' }] })}><Plus size={16} />Paso</button>
        </section>

        <section>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-display text-lg font-bold">Etiquetas</h2>
            <div className="flex gap-1.5">
              <button className="btn-ghost !px-2 !py-1.5" onClick={autoTag} title="Por reglas, sin conexión"><Wand2 size={16} />Reglas</button>
              <button className="btn-soft !py-1.5" onClick={aiTag} disabled={aiBusy}>{aiBusy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}Clasificar con IA</button>
            </div>
          </div>
          {aiMsg && <p className="mb-2 text-sm text-stone-600 dark:text-stone-300">{aiMsg}</p>}
          {DIMENSIONS.filter((d) => !d.computed && (!d.onlyDessert || isDessert)).map((d) => (
            <div key={d.id} className="mb-3">
              <h3 className="label">{d.label}</h3>
              <div className="flex flex-wrap gap-1.5">
                {d.values.map((v) => <Chip key={v.id} active={r.tags.includes(`${d.id}:${v.id}`)} onClick={() => toggleTag(`${d.id}:${v.id}`)}>{v.label}</Chip>)}
              </div>
            </div>
          ))}
          <div className="mb-3">
            <h3 className="label">Mis etiquetas</h3>
            <div className="flex flex-wrap gap-1.5">
              {custom.map((c) => <Chip key={c.id} active={r.tags.includes(`propia:${c.id}`)} onClick={() => toggleTag(`propia:${c.id}`)}>{c.label}</Chip>)}
            </div>
            <div className="mt-2 flex gap-2">
              <input className="input !py-2" placeholder="Nueva etiqueta (ej: receta de la abuela)" value={newTag} onChange={(e) => setNewTag(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addCustomTag()} />
              <button className="btn-soft" onClick={addCustomTag}><Plus size={16} /></button>
            </div>
          </div>
        </section>

        <button className="btn-primary w-full !py-3" onClick={save}>Guardar receta</button>
      </div>

      <Sheet open={paste} onClose={() => setPaste(false)} title="Pegar ingredientes" footer={
        <button className="btn-primary mb-2 w-full" onClick={() => {
          const parsed = pasteText.split('\n').map(parseIngredientLine).filter((x): x is RecipeIngredient => !!x);
          up({ ingredients: [...r.ingredients.filter((i) => i.name.trim()), ...parsed] });
          setPaste(false); setPasteText('');
        }}>Agregar</button>
      }>
        <p className="mb-2 text-sm text-stone-500">Un ingrediente por línea. Ej: “2 tazas de harina”, “1/2 kg de papas”, “sal a gusto”.</p>
        <textarea className="input min-h-48" value={pasteText} onChange={(e) => setPasteText(e.target.value)} />
      </Sheet>
    </div>
  );
}

function Num({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <div>
      <label className="label truncate">{label}</label>
      <input className="input !px-2 text-center" inputMode="numeric" value={value} onChange={(e) => onChange(Number(e.target.value.replace(/\D/g, '')) || 0)} aria-label={label} />
    </div>
  );
}

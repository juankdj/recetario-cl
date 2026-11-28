import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Refrigerator, Import, Replace, CalendarDays, Wand2 } from 'lucide-react';
import { useRecipes } from '../lib/hooks.ts';
import { INGREDIENTS, ingredientKeyFor, matchIngredient } from '../domain/ingredients.ts';
import { usePantryKeys } from '../lib/hooks.ts';
import { PageHeader, Chip } from '../components/ui.tsx';
import { RecipeImage } from '../components/RecipeImage.tsx';

/**
 * Asistente. "¿Qué cocino con lo que tengo?" funciona sin IA (coincidencia de ingredientes).
 * Importar, sustitutos y planificador usan la función de IA (etapa 5).
 */
export function AiHub() {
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
        return { r, missing, usesMine, score: usesMine * 2 - missing.length };
      })
      .filter((x) => x.usesMine > 0)
      .sort((a, b) => a.missing.length - b.missing.length || b.usesMine - a.usesMine)
      .slice(0, 12);
  }, [have, recipes, pantry.keys.size]); // eslint-disable-line

  const label = (k: string) => INGREDIENTS.find((i) => i.key === k)?.label ?? k.replace(/^x:/, '');

  return (
    <div>
      <PageHeader title="Asistente" />
      <div className="space-y-6 px-4 pb-6">
        <section className="card p-4">
          <h2 className="flex items-center gap-2 font-display text-lg font-bold"><Refrigerator size={20} />¿Qué cocino con lo que tengo?</h2>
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
        </section>

        <section>
          <h2 className="label">Con inteligencia artificial (próxima etapa)</h2>
          <div className="grid grid-cols-2 gap-2">
            {[
              [Import, 'Importar receta', 'Desde link, texto o foto de un recetario'],
              [Replace, 'Sustitutos', 'Para ingredientes caros o difíciles de encontrar'],
              [CalendarDays, 'Menú semanal', 'Según estación, presupuesto y proteínas'],
              [Wand2, 'Clasificar', 'Etiquetas automáticas para recetas nuevas'],
            ].map(([Icon, t, d]) => {
              const I = Icon as typeof Import;
              return (
                <div key={t as string} className="card p-3 opacity-70">
                  <I size={20} className="text-brand-700" />
                  <div className="mt-1 font-semibold">{t as string}</div>
                  <div className="text-xs text-stone-500">{d as string}</div>
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-stone-500">Mientras tanto, el editor ya clasifica recetas por reglas (“Clasificar automático”) y acepta listas de ingredientes pegadas.</p>
        </section>
      </div>
    </div>
  );
}

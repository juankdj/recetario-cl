import { useState } from 'react';
import { Search } from 'lucide-react';
import { useRecipes } from '../lib/hooks.ts';
import { fold } from '../domain/ingredients.ts';
import { Sheet, Stepper } from './ui.tsx';
import { RecipeImage } from './RecipeImage.tsx';

export function RecipePicker({ open, onClose, onDone, initial = [] }: {
  open: boolean; onClose: () => void; onDone: (sel: { recipeId: string; servings: number }[]) => void;
  initial?: { recipeId: string; servings: number }[];
}) {
  const recipes = useRecipes();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<Map<string, number>>(() => new Map(initial.map((x) => [x.recipeId, x.servings])));
  const shown = recipes.filter((r) => fold(r.name).includes(fold(q)));
  return (
    <Sheet open={open} onClose={onClose} title="Elige recetas" footer={
      <button className="btn-primary mb-2 w-full" disabled={!sel.size} onClick={() => onDone([...sel].map(([recipeId, servings]) => ({ recipeId, servings })))}>
        Listo ({sel.size} {sel.size === 1 ? 'receta' : 'recetas'})
      </button>
    }>
      <div className="relative mb-3">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
        <input className="input !pl-9" placeholder="Buscar receta" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <ul className="space-y-2">
        {shown.map((r) => {
          const on = sel.has(r.id);
          return (
            <li key={r.id} className={`flex items-center gap-3 rounded-xl p-2 ring-1 ${on ? 'bg-brand-50 ring-brand-400 dark:bg-brand-800/20' : 'ring-stone-200 dark:ring-stone-800'}`}>
              <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => {
                const m = new Map(sel);
                if (on) m.delete(r.id); else m.set(r.id, r.servings);
                setSel(m);
              }}>
                <RecipeImage recipe={r} className="h-12 w-12 shrink-0 rounded-lg [&>span]:!text-2xl" />
                <span className="truncate font-medium">{r.name}</span>
              </button>
              {on && <Stepper value={sel.get(r.id)!} onChange={(n) => setSel(new Map(sel).set(r.id, n))} label="Porciones" />}
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}

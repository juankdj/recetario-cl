import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, ShoppingCart, Trash2 } from 'lucide-react';
import { db, uid } from '../db.ts';
import { Empty, PageHeader } from '../components/ui.tsx';
import { RecipePicker } from '../components/RecipePicker.tsx';

export function Lists() {
  const lists = useLiveQuery(() => db.lists.orderBy('createdAt').reverse().toArray(), []) ?? [];
  const recipes = useLiveQuery(() => db.recipes.toArray(), []) ?? [];
  const [picking, setPicking] = useState(false);
  const nav = useNavigate();
  const names = new Map(recipes.map((r) => [r.id, r.name]));

  const create = async (sel: { recipeId: string; servings: number }[]) => {
    const id = uid();
    await db.lists.put({
      id, name: `Semana del ${new Date().toLocaleDateString('es-CL', { day: 'numeric', month: 'long' })}`,
      createdAt: Date.now(), recipes: sel, extras: [], checked: {}, storeMode: 'cheapest',
    });
    nav(`/compras/${id}`);
  };

  return (
    <div>
      <PageHeader title="Listas de compras" right={<button className="btn-primary" onClick={() => setPicking(true)}><Plus size={18} />Nueva</button>} />
      <div className="space-y-3 px-4">
        {!lists.length && <Empty>Elige varias recetas para la semana y te armo una lista consolidada, con precios de Jumbo y Líder.<br /><button className="btn-primary mt-3" onClick={() => setPicking(true)}><Plus size={16} />Crear lista</button></Empty>}
        {lists.map((l) => {
          const checked = Object.values(l.checked).filter(Boolean).length;
          return (
            <div key={l.id} className="card flex items-center gap-3 p-4">
              <Link to={`/compras/${l.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                <span className="rounded-xl bg-brand-100 p-3 text-brand-800 dark:bg-brand-800/30 dark:text-brand-200"><ShoppingCart size={20} /></span>
                <div className="min-w-0">
                  <div className="truncate font-semibold">{l.name}</div>
                  <div className="truncate text-xs text-stone-500">{l.recipes.map((r) => names.get(r.recipeId)).filter(Boolean).join(', ') || 'Sin recetas'}{checked ? ` · ${checked} comprados` : ''}</div>
                </div>
              </Link>
              <button className="btn-ghost !p-2" onClick={() => confirm('¿Eliminar esta lista?') && db.lists.delete(l.id)} aria-label="Eliminar lista"><Trash2 size={18} /></button>
            </div>
          );
        })}
      </div>
      <RecipePicker open={picking} onClose={() => setPicking(false)} onDone={(sel) => { setPicking(false); if (sel.length) create(sel); }} />
    </div>
  );
}

import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { db } from '../db.ts';
import { usePantryKeys } from '../lib/hooks.ts';
import { INGREDIENTS, matchIngredient, searchTermFor } from '../domain/ingredients.ts';
import { Chip, PageHeader } from '../components/ui.tsx';

const SUGGESTED = ['sal', 'pimienta', 'aceite', 'aceite-oliva', 'azucar', 'harina', 'vinagre', 'comino', 'oregano', 'aji-color', 'merken', 'laurel', 'polvos-hornear', 'vainilla', 'arroz', 'caldo', 'ajo', 'cebolla', 'maicena', 'agua'];

export function Pantry() {
  const { items, keys } = usePantryKeys();
  const [text, setText] = useState('');
  const add = async (raw: string) => {
    const t = raw.trim();
    if (!t) return;
    const info = matchIngredient(t);
    await db.pantry.put(info ? { key: info.key, label: info.label } : { key: `x:${searchTermFor(t)}`, label: t });
    setText('');
  };
  return (
    <div>
      <PageHeader title="Mi despensa" subtitle="Lo que ya tienes no se cotiza ni se agrega a la lista de compras" />
      <div className="px-4">
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); add(text); }}>
          <input className="input" list="ing-list" placeholder="Agregar (ej: merkén)" value={text} onChange={(e) => setText(e.target.value)} />
          <datalist id="ing-list">{INGREDIENTS.map((i) => <option key={i.key} value={i.label} />)}</datalist>
          <button className="btn-primary"><Plus size={18} /></button>
        </form>
        <div className="mt-4 flex flex-wrap gap-2">
          {items.sort((a, b) => a.label.localeCompare(b.label)).map((p) => (
            <span key={p.key} className="inline-flex items-center gap-1 rounded-full bg-emerald-100 py-1.5 pl-3 pr-1.5 text-sm font-medium text-emerald-900 dark:bg-emerald-900/30 dark:text-emerald-200">
              {p.label}
              <button onClick={() => db.pantry.delete(p.key)} className="rounded-full p-0.5 hover:bg-emerald-200 dark:hover:bg-emerald-800" aria-label={`Quitar ${p.label}`}><X size={14} /></button>
            </span>
          ))}
          {!items.length && <p className="text-sm text-stone-500">Tu despensa está vacía.</p>}
        </div>
        <h2 className="label mt-6">Sugerencias de básicos</h2>
        <div className="flex flex-wrap gap-2">
          {SUGGESTED.filter((k) => !keys.has(k)).map((k) => {
            const i = INGREDIENTS.find((x) => x.key === k)!;
            return <Chip key={k} onClick={() => db.pantry.put({ key: k, label: i.label })}>+ {i.label}</Chip>;
          })}
        </div>
      </div>
    </div>
  );
}

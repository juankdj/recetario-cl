import { RefreshCw, ExternalLink, AlertTriangle, Pencil } from 'lucide-react';
import { useState } from 'react';
import type { StoreId } from '../domain/types.ts';
import { clp } from '../domain/units.ts';
import { ago, clearPreferred, FALLBACK_URL, setPreferred, usePriceEntry } from '../lib/prices.ts';
import { fmtNeed, planPurchase, primaryNeed, relevance, STORES, type ShoppingLine } from '../lib/shopping.ts';
import type { Chooser } from '../lib/costing.ts';
import { ProductRow } from './ProductRow.tsx';
import { Sheet } from './ui.tsx';

export function IngredientPriceSheet({ line, open, onClose, choose }: { line: ShoppingLine; open: boolean; onClose: () => void; choose: Chooser }) {
  const [term, setTerm] = useState(line.term);
  const [draft, setDraft] = useState(line.term);
  const need = primaryNeed(line);
  return (
    <Sheet open={open} onClose={onClose} title={line.label}>
      <p className="text-sm text-stone-600 dark:text-stone-300">
        {need ? <>Necesitas <b>{line.needs.map(fmtNeed).join(' + ')}</b>.</> : 'Cantidad al gusto.'}
        {line.fromRecipes.length > 0 && <> Para: {line.fromRecipes.join(', ')}.</>}
      </p>
      <p className="mt-1 text-xs text-stone-500">Toca ✓ para guardar tu producto preferido; se usará siempre para este ingrediente.</p>
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); setTerm(draft.trim() || line.term); }}>
        <div className="relative flex-1">
          <Pencil size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
          <input className="input !py-2 !pl-8 text-sm" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Término de búsqueda" />
        </div>
        <button className="btn-soft !py-2">Buscar</button>
      </form>
      {STORES.map((s) => (
        <StoreResults key={s.id + term} store={s.id} name={s.name} term={term} line={line} choose={choose} />
      ))}
    </Sheet>
  );
}

function StoreResults({ store, name, term, line, choose }: { store: StoreId; name: string; term: string; line: ShoppingLine; choose: Chooser }) {
  const { entry, loading, refresh } = usePriceEntry(store, term, true);
  const chosen = choose(line, store);
  const need = primaryNeed(line);
  const products = (entry?.products ?? [])
    .map((p, i) => ({ p, i, r: relevance(p.name, term) }))
    .sort((a, b) => Number(b.r >= 1) - Number(a.r >= 1) || a.i - b.i)
    .map((x) => x.p);
  return (
    <section className="mt-5">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="font-display font-bold">{name}</h3>
        <div className="flex items-center gap-2 text-xs text-stone-500">
          {entry && !loading && <span>Consultado {ago(entry.fetchedAt)}</span>}
          <button onClick={refresh} disabled={loading} className="btn-ghost !p-1.5" aria-label={`Actualizar precios de ${name}`}>
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>
      {entry?.error && (
        <div className="mb-2 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-900/20 dark:text-amber-200">
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <div>No se pudo buscar automáticamente ({entry.error}). <a className="font-semibold underline" href={entry.fallbackUrl} target="_blank" rel="noreferrer">Buscar “{term}” en {name}</a></div>
        </div>
      )}
      {loading && !entry && <div className="animate-pulse rounded-xl bg-stone-100 p-6 text-center text-sm text-stone-500 dark:bg-stone-800">Buscando en {name}…</div>}
      <div className="space-y-2">
        {products.slice(0, 10).map((p) => {
          const plan = planPurchase(need, p, line.info);
          const isChosen = chosen?.product.sku === p.sku;
          const leftover = plan.realCost - plan.usedCost > 1;
          const extra = `${plan.explain} → pagas ${clp(plan.realCost)}${leftover ? ` (usas ~${clp(plan.usedCost)})` : ''}${isChosen && !chosen?.preferred ? ' · elegido automáticamente' : ''}`;
          return (
            <ProductRow
              key={p.sku}
              product={p}
              selected={isChosen && !!chosen?.preferred}
              extra={extra}
              onSelect={() => (isChosen && chosen?.preferred ? clearPreferred(line.id, store) : setPreferred(line.id, store, p))}
            />
          );
        })}
      </div>
      {entry && !entry.error && !products.length && <p className="text-sm text-stone-500">Sin resultados para “{term}”. Prueba otro término.</p>}
      <a href={FALLBACK_URL[store](term)} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-brand-700 dark:text-brand-400">
        Ver búsqueda en {name} <ExternalLink size={14} />
      </a>
    </section>
  );
}

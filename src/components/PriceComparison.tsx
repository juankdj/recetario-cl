import { useMemo, useState } from 'react';
import { RefreshCw, Search, Star, ChevronRight, Archive } from 'lucide-react';
import { clp } from '../domain/units.ts';
import { fetchPrices, ago } from '../lib/prices.ts';
import { compare, fmtNeed, STORES, type ShoppingLine } from '../lib/shopping.ts';
import { usePriceContext } from '../lib/costing.ts';
import { cacheId } from '../lib/prices.ts';
import { IngredientPriceSheet } from './IngredientPriceSheet.tsx';

export function PriceComparison({ lines }: { lines: ShoppingLine[] }) {
  const { choose, priceMap } = usePriceContext();
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const [open, setOpen] = useState<ShoppingLine | null>(null);
  const toBuy = lines.filter((l) => !l.inPantry);
  const pantry = lines.filter((l) => l.inPantry);
  const cmp = useMemo(() => compare(lines, choose), [lines, choose]);

  const cachedAt = toBuy.flatMap((l) => STORES.map((s) => priceMap.get(cacheId(s.id, l.term))?.fetchedAt)).filter((x): x is number => !!x);
  const missingSearch = toBuy.filter((l) => STORES.some((s) => !priceMap.get(cacheId(s.id, l.term)))).length;
  const oldest = cachedAt.length ? Math.min(...cachedAt) : undefined;

  const searchAll = async (force: boolean) => {
    const jobs = toBuy.flatMap((l) => STORES.map((s) => ({ l, s: s.id })))
      .filter(({ l, s }) => force || !priceMap.get(cacheId(s, l.term)));
    setBusy({ done: 0, total: jobs.length });
    let done = 0;
    await Promise.all(jobs.map(({ l, s }) => fetchPrices(s, l.term, force).finally(() => setBusy({ done: ++done, total: jobs.length }))));
    setBusy(null);
  };

  const best = Math.min(cmp.combo.total, ...STORES.map((s) => cmp.totals[s.id].missing ? Infinity : cmp.totals[s.id].total));

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        {missingSearch > 0 && (
          <button className="btn-primary" onClick={() => searchAll(false)} disabled={!!busy}>
            <Search size={16} /> Buscar precios ({missingSearch} ingredientes)
          </button>
        )}
        {cachedAt.length > 0 && (
          <button className="btn-soft" onClick={() => searchAll(true)} disabled={!!busy}>
            <RefreshCw size={16} className={busy ? 'animate-spin' : ''} /> Actualizar
          </button>
        )}
        {oldest && !busy && <span className="text-xs text-stone-500">Precios consultados {ago(oldest)}</span>}
        {busy && <span className="text-xs text-stone-500">Consultando {busy.done}/{busy.total}… (con pausas para no saturar los sitios)</span>}
      </div>

      {cachedAt.length > 0 && (
        <div className="mt-3 grid grid-cols-3 gap-2">
          {STORES.map((s) => {
            const t = cmp.totals[s.id];
            return (
              <div key={s.id} className={`card p-3 ${!t.missing && t.total === best ? 'ring-2 ring-emerald-500' : ''}`}>
                <div className="text-xs font-semibold" style={{ color: s.color }}>Todo en {s.name}</div>
                {t.missing === cmp.quotes.length ? (
                  <>
                    <div className="text-base font-bold text-stone-400">Sin datos</div>
                    <div className="text-[11px] text-stone-500">usa los links por ingrediente</div>
                  </>
                ) : (
                  <>
                    <div className="text-lg font-bold tabular-nums">{clp(t.total)}</div>
                    <div className="text-[11px] text-stone-500">{t.missing ? `faltan ${t.missing}` : 'completo'}</div>
                  </>
                )}
              </div>
            );
          })}
          <div className={`card p-3 ${cmp.combo.total === best ? 'ring-2 ring-emerald-500' : ''}`}>
            <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">Combinación más barata</div>
            <div className="text-lg font-bold tabular-nums">{clp(cmp.combo.total)}</div>
            <div className="text-[11px] text-stone-500">{STORES.filter((s) => cmp.combo.byStore[s.id] > 0).map((s) => `${s.name} ${clp(cmp.combo.byStore[s.id])}`).join(' + ') || '—'}</div>
          </div>
        </div>
      )}
      {cachedAt.length > 0 && <p className="mt-1 text-[11px] text-stone-500">Totales = lo que pagas en caja (envases completos). Ahorro de la combinación vs. el mejor supermercado único: {clp(Math.max(0, Math.min(...STORES.map((s) => cmp.totals[s.id].missing ? Infinity : cmp.totals[s.id].total)) - cmp.combo.total))}.</p>}

      <ul className="mt-3 divide-y divide-stone-200 dark:divide-stone-800">
        {cmp.quotes.map((q) => (
          <li key={q.line.id}>
            <button className="flex w-full items-center gap-3 py-2.5 text-left" onClick={() => setOpen(q.line)}>
              <div className="min-w-0 flex-1">
                <div className="font-medium">{q.line.label}</div>
                <div className="text-xs text-stone-500">{q.line.needs.length ? q.line.needs.map(fmtNeed).join(' + ') : 'al gusto'} · busca “{q.line.term}”</div>
                {q.cheapest && <div className="truncate text-xs text-stone-500">{q.byStore[q.cheapest]!.product.name} · {q.byStore[q.cheapest]!.explain}</div>}
              </div>
              <div className="flex shrink-0 gap-3 text-right text-sm tabular-nums">
                {STORES.map((s) => {
                  const p = q.byStore[s.id];
                  return (
                    <div key={s.id} className="w-16">
                      <div className="text-[10px] font-semibold" style={{ color: s.color }}>{s.name}</div>
                      <div className={q.cheapest === s.id ? 'font-bold text-emerald-700 dark:text-emerald-400' : 'text-stone-500'}>
                        {p ? clp(p.realCost) : '—'}
                        {(p as { preferred?: boolean } | undefined)?.preferred && <Star size={10} className="ml-0.5 inline fill-amber-400 text-amber-400" />}
                      </div>
                    </div>
                  );
                })}
              </div>
              <ChevronRight size={16} className="text-stone-400" />
            </button>
          </li>
        ))}
      </ul>
      {pantry.length > 0 && (
        <p className="mt-2 flex items-start gap-1.5 text-xs text-stone-500"><Archive size={14} className="shrink-0" />En tu despensa (no se cotizan): {pantry.map((p) => p.label).join(', ')}.</p>
      )}
      {open && <IngredientPriceSheet line={open} open onClose={() => setOpen(null)} choose={choose} />}
    </div>
  );
}

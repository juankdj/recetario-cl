import { ExternalLink, Check } from 'lucide-react';
import type { Product } from '../domain/types.ts';
import { clp } from '../domain/units.ts';

export function ProductRow({ product, selected, onSelect, extra }: { product: Product; selected?: boolean; onSelect?: () => void; extra?: string }) {
  const unit = product.unitPrice && product.unitPriceUnit ? `${clp(product.unitPrice)}/${product.unitPriceUnit}` : null;
  return (
    <div className={`flex items-center gap-3 rounded-xl p-2 ${selected ? 'bg-brand-50 ring-2 ring-brand-500 dark:bg-brand-800/20' : 'bg-white ring-1 ring-stone-200 dark:bg-stone-900 dark:ring-stone-700'}`}>
      {product.image ? (
        <img src={product.image} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-14 w-14 shrink-0 rounded-lg bg-white object-contain" />
      ) : <div className="h-14 w-14 shrink-0 rounded-lg bg-stone-100 dark:bg-stone-800" />}
      <div className="min-w-0 flex-1">
        <div className="line-clamp-2 text-sm font-medium leading-tight">{product.name}</div>
        <div className="text-xs text-stone-500">{[product.brand, product.soldByWeight ? 'granel' : null, unit].filter(Boolean).join(' · ')}</div>
        <div className="mt-0.5 flex items-baseline gap-2">
          <span className="font-bold">{clp(product.price)}</span>
          {product.onSale && product.listPrice && <span className="text-xs text-stone-400 line-through">{clp(product.listPrice)}</span>}
          {product.onSale && <span className="rounded bg-rose-100 px-1.5 text-[10px] font-bold uppercase text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">Oferta</span>}
          {!product.inStock && <span className="text-[10px] font-bold uppercase text-stone-400">Sin stock</span>}
        </div>
        {extra && <div className="text-xs text-stone-500">{extra}</div>}
      </div>
      <div className="flex shrink-0 flex-col items-center gap-1">
        {onSelect && (
          <button onClick={onSelect} className={`rounded-lg p-2 ${selected ? 'bg-brand-700 text-white' : 'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300'}`} aria-label={selected ? 'Producto preferido (tocar para quitar)' : 'Elegir como preferido'}>
            <Check size={16} />
          </button>
        )}
        <a href={product.url} target="_blank" rel="noreferrer" className="rounded-lg p-2 text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800" aria-label="Ver en el supermercado">
          <ExternalLink size={16} />
        </a>
      </div>
    </div>
  );
}

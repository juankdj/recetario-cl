import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db.ts';
import type { PriceCacheEntry, PreferredProduct, Product, StoreId } from '../domain/types.ts';
import type { SearchResponse } from '../../shared/supermarkets/types.ts';
import { fold } from '../domain/ingredients.ts';

export const FALLBACK_URL: Record<StoreId, (t: string) => string> = {
  jumbo: (t) => `https://www.jumbo.cl/busqueda?ft=${encodeURIComponent(t)}`,
  lider: (t) => `https://www.lider.cl/search?q=${encodeURIComponent(t)}`,
};

/** Duración de la caché local antes de considerar un precio "antiguo". */
export const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
/** Si un sitio falló o bloqueó, no se vuelve a consultar automáticamente antes de este plazo. */
export const ERROR_TTL_MS = 6 * 60 * 60 * 1000;

export function apiBase(): string {
  try {
    const custom = localStorage.getItem('priceApi');
    if (custom) return custom.replace(/\/$/, '');
  } catch { /* sin storage */ }
  return (import.meta.env.VITE_PRICE_API as string | undefined)?.replace(/\/$/, '') || '/api/super-search';
}

export const cacheId = (store: StoreId, term: string) => `${store}|${fold(term)}`;

// Cola: máximo 2 peticiones simultáneas desde el dispositivo.
let active = 0;
const queue: (() => void)[] = [];
const inflight = new Map<string, Promise<PriceCacheEntry>>();

function schedule<T>(fn: () => Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const run = () => {
      active++;
      fn().then(resolve, reject).finally(() => {
        active--;
        queue.shift()?.();
      });
    };
    if (active < 2) run();
    else queue.push(run);
  });
}

export async function fetchPrices(store: StoreId, term: string, force = false): Promise<PriceCacheEntry> {
  const id = cacheId(store, term);
  if (!force) {
    const hit = await db.priceCache.get(id);
    if (hit && Date.now() - hit.fetchedAt < (hit.error ? ERROR_TTL_MS : CACHE_TTL_MS)) return hit;
  }
  const running = inflight.get(id);
  if (running) return running;
  const p = schedule(async () => {
    let entry: PriceCacheEntry;
    try {
      const url = `${apiBase()}?store=${store}&q=${encodeURIComponent(fold(term))}${force ? '&force=1' : ''}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error(`El servidor de precios respondió ${res.status}`);
      const body = (await res.json()) as SearchResponse;
      entry = {
        id, store, term: fold(term), products: body.products ?? [],
        fetchedAt: Date.parse(body.fetchedAt) || Date.now(),
        error: body.error, fallbackUrl: body.fallbackUrl || FALLBACK_URL[store](term),
      };
    } catch (e) {
      const offline = typeof navigator !== 'undefined' && !navigator.onLine;
      entry = {
        id, store, term: fold(term), products: [], fetchedAt: Date.now(),
        error: offline ? 'Sin conexión' : (e as Error).message, fallbackUrl: FALLBACK_URL[store](term),
      };
      // conserva productos antiguos si existían
      const old = await db.priceCache.get(id);
      if (old?.products.length) entry = { ...old, error: entry.error };
    }
    await db.priceCache.put(entry);
    return entry;
  }).finally(() => inflight.delete(id));
  inflight.set(id, p);
  return p;
}

/** Lee caché y, si `auto`, busca cuando falta o está vencida. */
export function usePriceEntry(store: StoreId, term: string, auto: boolean) {
  const id = cacheId(store, term);
  const entry = useLiveQuery(() => db.priceCache.get(id), [id]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!auto) return; // fetchPrices revisa la caché antes de pedir, así no se duplica
    const stale = !entry || Date.now() - entry.fetchedAt > CACHE_TTL_MS;
    if (stale && !loading) {
      setLoading(true);
      fetchPrices(store, term).finally(() => setLoading(false));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, auto, entry?.fetchedAt]);
  const refresh = async () => {
    setLoading(true);
    try { await fetchPrices(store, term, true); } finally { setLoading(false); }
  };
  return { entry, loading, refresh };
}

export async function setPreferred(ingredientKey: string, store: StoreId, product: Product) {
  const rec: PreferredProduct = { id: `${ingredientKey}|${store}`, ingredientKey, store, product, savedAt: Date.now() };
  await db.preferred.put(rec);
}

export async function clearPreferred(ingredientKey: string, store: StoreId) {
  await db.preferred.delete(`${ingredientKey}|${store}`);
}

/** "hace 3 horas" */
export function ago(ts: number): string {
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 60) return 'hace un momento';
  const m = Math.round(s / 60);
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} ${h === 1 ? 'hora' : 'horas'}`;
  const d = Math.round(h / 24);
  return `hace ${d} ${d === 1 ? 'día' : 'días'}`;
}

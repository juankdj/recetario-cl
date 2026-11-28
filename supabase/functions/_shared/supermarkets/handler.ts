import type { FetchLike, SearchResponse, StoreAdapter, StoreId } from './types.ts';
import { jumbo } from './jumbo.ts';
import { lider } from './lider.ts';

export const ADAPTERS: Record<StoreId, StoreAdapter> = { jumbo, lider };

// Caché en memoria del proceso (la Edge Function puede además usar la tabla price_cache).
const TTL_MS = 6 * 60 * 60 * 1000;
const memo = new Map<string, SearchResponse>();
// Límite simple: máx. 1 petición por segundo por supermercado.
const lastHit = new Map<StoreId, number>();

async function politeDelay(store: StoreId) {
  const wait = (lastHit.get(store) ?? 0) + 1000 - Date.now();
  lastHit.set(store, Math.max(Date.now(), (lastHit.get(store) ?? 0) + 1000));
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
}

export async function searchStore(store: StoreId, term: string, fetchFn: FetchLike, force = false): Promise<SearchResponse> {
  const adapter = ADAPTERS[store];
  const q = term.trim().toLowerCase().slice(0, 80);
  const key = `${store}|${q}`;
  const hit = memo.get(key);
  if (!force && hit && Date.now() - Date.parse(hit.fetchedAt) < TTL_MS) return { ...hit, cached: true };
  const base = { store, term: q, fallbackUrl: adapter.searchUrl(q) };
  try {
    await politeDelay(store);
    const products = (await adapter.search(q, fetchFn)).slice(0, 24);
    const r: SearchResponse = { ...base, products, fetchedAt: new Date().toISOString() };
    memo.set(key, r);
    return r;
  } catch (e) {
    return { ...base, products: [], fetchedAt: new Date().toISOString(), error: (e as Error).message };
  }
}

/** Punto de entrada HTTP común: ?store=jumbo&q=palta[&force=1] */
export async function handleSearchRequest(params: URLSearchParams, fetchFn: FetchLike) {
  const store = params.get('store') as StoreId;
  const q = params.get('q') ?? '';
  if (!ADAPTERS[store]) return { status: 400, body: { error: `Supermercado desconocido: ${store}` } };
  if (q.trim().length < 2) return { status: 400, body: { error: 'Término de búsqueda muy corto' } };
  return { status: 200, body: await searchStore(store, q, fetchFn, params.get('force') === '1') };
}

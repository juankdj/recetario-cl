// Tipos compartidos entre la app, el proxy local (Vite) y la Edge Function (Deno).
// Sin dependencias de Node ni de Deno: solo `fetch`.

export type StoreId = 'jumbo' | 'lider';

export type BaseUnit = 'g' | 'ml' | 'un';

export interface Product {
  store: StoreId;
  sku: string;
  name: string;
  brand?: string;
  url: string;
  image?: string;
  /** Precio por envase en CLP (el que se paga). */
  price: number;
  /** Precio normal, si el producto está en oferta. */
  listPrice?: number;
  onSale: boolean;
  /** Precio por kilo / litro / unidad informado por el sitio. */
  unitPrice?: number;
  unitPriceUnit?: 'kg' | 'l' | 'un';
  /** Contenido del envase en unidad base. */
  pack?: { amount: number; unit: BaseUnit };
  /** Se vende a granel: el precio final depende de lo que se pese. */
  soldByWeight: boolean;
  inStock: boolean;
  promo?: string;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface StoreAdapter {
  id: StoreId;
  name: string;
  /** Link a la página de resultados del sitio (fallback si la búsqueda falla). */
  searchUrl(term: string): string;
  /** Busca y devuelve productos normalizados. Lanza error si el sitio bloquea o cambia. */
  search(term: string, fetchFn: FetchLike): Promise<Product[]>;
}

export interface SearchResponse {
  store: StoreId;
  term: string;
  products: Product[];
  fetchedAt: string;
  fallbackUrl: string;
  error?: string;
  cached?: boolean;
}

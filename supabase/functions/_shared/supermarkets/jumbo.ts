import type { Product, StoreAdapter } from './types.ts';
import { normUnitLabel, parsePack } from './parse.ts';

/**
 * Jumbo (Cencosud). El sitio migró de VTEX "clásico" a Next.js: los endpoints
 * /api/catalog_system/... y intelligent-search responden 404 desde 2025-2026.
 * La página /busqueda?ft= se renderiza en servidor e incluye:
 *   1. objetos de producto ({"productId":...,"items":[{price,listPrice,ppumPrice,...}]})
 *      dentro del payload RSC (self.__next_f.push)
 *   2. un JSON-LD schema.org ItemList (respaldo, menos datos)
 * Santa Isabel usa la misma plataforma: este adaptador sirve de base.
 */
const BASE = 'https://www.jumbo.cl';

export const jumbo: StoreAdapter = {
  id: 'jumbo',
  name: 'Jumbo',
  searchUrl: (term) => `${BASE}/busqueda?ft=${encodeURIComponent(term)}`,
  async search(term, fetchFn) {
    const res = await fetchFn(jumbo.searchUrl(term), {
      headers: {
        'user-agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Mobile Safari/537.36',
        'accept-language': 'es-CL,es;q=0.9',
        accept: 'text/html',
      },
    });
    if (!res.ok) throw new Error(`Jumbo respondió ${res.status}`);
    return parseJumboHtml(await res.text());
  },
};

export function parseJumboHtml(html: string): Product[] {
  const rsc = decodeRsc(html);
  const fromObjects = extractObjects(rsc, '{"productId":')
    .map(toProduct)
    .filter((p): p is Product => !!p);
  const seen = new Set<string>();
  const unique = fromObjects.filter((p) => (seen.has(p.sku) ? false : (seen.add(p.sku), true)));
  if (unique.length) return unique;
  return parseJsonLd(rsc || html);
}

function decodeRsc(html: string): string {
  const parts: string[] = [];
  const re = /self\.__next_f\.push\(\[1,"((?:[^"\\]|\\.)*)"\]\)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    try {
      parts.push(JSON.parse(`"${m[1]}"`));
    } catch {
      /* fragmento ilegible: se ignora */
    }
  }
  return parts.join('');
}

/** Extrae objetos JSON balanceados que empiezan con `prefix`. */
export function extractObjects(s: string, prefix: string): any[] {
  const out: any[] = [];
  let i = 0;
  while ((i = s.indexOf(prefix, i)) >= 0) {
    let depth = 0, inStr = false, esc = false, j = i;
    for (; j < s.length; j++) {
      const c = s[j];
      if (inStr) {
        if (esc) esc = false;
        else if (c === '\\') esc = true;
        else if (c === '"') inStr = false;
      } else if (c === '"') inStr = true;
      else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) break;
    }
    try {
      out.push(JSON.parse(s.slice(i, j + 1)));
    } catch {
      /* objeto incompleto */
    }
    i = j + 1;
  }
  return out;
}

function toProduct(o: any): Product | undefined {
  const it = o?.items?.[0];
  if (!it || typeof it.price !== 'number' || !it.name) return undefined;
  const byWeight = it.measurementUnit === 'kg';
  const listPrice = typeof it.listPrice === 'number' && it.listPrice > it.price ? it.listPrice : undefined;
  const promo = it.promotions?.[0]?.description || o.event?.aliasName || undefined;
  return {
    store: 'jumbo',
    sku: String(it.skuId ?? o.productId),
    name: it.name,
    brand: typeof o.brand === 'string' ? o.brand : undefined,
    url: `${BASE}/${o.slug}/p`,
    image: Array.isArray(it.images) ? it.images[0] : undefined,
    price: it.price,
    listPrice,
    onSale: !!listPrice,
    unitPrice: typeof it.ppumPrice === 'number' ? it.ppumPrice : undefined,
    unitPriceUnit: normUnitLabel(it.ppumMeasurementUnit),
    pack: byWeight
      ? { amount: Math.round((it.unitMultiplier || 1) * 1000), unit: 'g' }
      : parsePack(it.name),
    soldByWeight: byWeight,
    inStock: it.stock !== false,
    promo: listPrice ? promo : undefined,
  };
}

function parseJsonLd(s: string): Product[] {
  const lists = extractObjects(s, '{"@context":"https://schema.org","@type":"ItemList"');
  const out: Product[] = [];
  for (const l of lists) {
    for (const el of l.itemListElement ?? []) {
      const p = el.item;
      const price = Number(p?.offers?.price);
      if (!p?.name || !price) continue;
      const strike = (p.offers.priceSpecification ?? []).find((x: any) => /Strikethrough/.test(x.priceType ?? ''));
      const listPrice = strike && strike.price > price ? Number(strike.price) : undefined;
      out.push({
        store: 'jumbo',
        sku: String(p.url ?? el.url).replace(/^.*jumbo\.cl\//, '').replace(/\/p$/, ''),
        name: p.name,
        brand: p.brand?.name,
        url: p.url ?? el.url,
        image: p.image,
        price,
        listPrice,
        onSale: !!listPrice,
        pack: parsePack(p.name),
        soldByWeight: /granel|aprox/i.test(p.name),
        inStock: !/OutOfStock/.test(p.offers.availability ?? ''),
      });
    }
  }
  return out;
}

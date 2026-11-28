import type { Product, StoreAdapter } from './types.ts';
import { normUnitLabel, parseClp, parsePack } from './parse.ts';

/**
 * Líder (Walmart Chile). El buscador es Next.js y entrega los resultados en
 * <script id="__NEXT_DATA__"> → props.pageProps.initialData.searchResult.itemStacks[].items[].
 * Importante: Walmart usa protección anti-bots; desde IPs de datacenter puede
 * responder con un captcha. En ese caso se lanza error y la app muestra el link directo.
 */
const BASE = 'https://www.lider.cl';

export const lider: StoreAdapter = {
  id: 'lider',
  name: 'Líder',
  searchUrl: (term) => `${BASE}/search?q=${encodeURIComponent(term)}`,
  async search(term, fetchFn) {
    const res = await fetchFn(lider.searchUrl(term), {
      headers: {
        'user-agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Mobile Safari/537.36',
        'accept-language': 'es-CL,es;q=0.9',
        accept: 'text/html',
      },
    });
    if ([403, 429, 444].includes(res.status)) throw new Error('Líder no permite consultas automáticas desde este servidor');
    if (!res.ok) throw new Error(`Líder respondió ${res.status}`);
    return parseLiderHtml(await res.text());
  },
};

export function parseLiderHtml(html: string): Product[] {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) {
    if (/captcha|px-captcha|blocked/i.test(html)) throw new Error('Líder bloqueó la búsqueda (captcha)');
    throw new Error('Líder cambió su página: no se encontró __NEXT_DATA__');
  }
  const data = JSON.parse(m[1]);
  const stacks: any[] = data?.props?.pageProps?.initialData?.searchResult?.itemStacks ?? [];
  const out: Product[] = [];
  const seen = new Set<string>();
  for (const st of stacks) {
    for (const it of st.items ?? []) {
      if (!it?.name || !it.priceInfo || !it.canonicalUrl) continue;
      const price = parseClp(it.priceInfo.linePrice) ?? parseClp(it.priceInfo.itemPrice);
      if (!price) continue;
      const sku = String(it.usItemId ?? it.id ?? it.canonicalUrl);
      if (seen.has(sku)) continue;
      seen.add(sku);
      const was = parseClp(it.priceInfo.wasPrice);
      const unitStr: string = it.priceInfo.unitPrice ?? '';
      const unitLabel = unitStr.split('/')[1];
      let unitPrice = parseClp(unitStr.split('/')[0]);
      let unitPriceUnit = normUnitLabel(unitLabel);
      if (unitLabel && /gramo/i.test(unitLabel) && unitPrice) {
        unitPrice *= 1000;
        unitPriceUnit = 'kg';
      }
      const byWeight = !!it.priceInfo.finalCostByWeight || it.salesUnitType === 'EACH_WEIGHT' || it.salesUnitType === 'WEIGHT';
      let pack = parsePack(it.name);
      if (!pack && byWeight && unitPriceUnit === 'kg' && unitPrice) {
        pack = { amount: Math.round((price / unitPrice) * 1000), unit: 'g' };
      }
      out.push({
        store: 'lider',
        sku,
        name: it.name,
        brand: it.brand && !/^multi ?marca$/i.test(it.brand) ? it.brand : undefined,
        url: BASE + it.canonicalUrl,
        image: it.imageInfo?.thumbnailUrl,
        price,
        listPrice: was && was > price ? was : undefined,
        onSale: !!(was && was > price),
        unitPrice,
        unitPriceUnit,
        pack,
        soldByWeight: byWeight,
        inStock: it.availabilityStatusV2?.value !== 'OUT_OF_STOCK',
      });
    }
  }
  return out;
}

// Vercel Edge Function: /api/super-search?store=jumbo&q=palta
// Mismo código de adaptadores que el proxy local y la Edge Function de Supabase.
import { handleSearchRequest } from '../shared/supermarkets/handler.ts';

export const config = { runtime: 'edge', regions: ['gru1'] }; // São Paulo: la región más cercana a Chile

export default async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const r = await handleSearchRequest(url.searchParams, fetch);
  const failed = r.status !== 200 || !!(r.body as { error?: string }).error;
  return new Response(JSON.stringify(r.body), {
    status: r.status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      // caché en la CDN de Vercel: 6 h para resultados buenos, 5 min si falló
      'cache-control': failed ? 'public, s-maxage=300' : 'public, s-maxage=21600, stale-while-revalidate=86400',
    },
  });
}

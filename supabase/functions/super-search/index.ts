// Supabase Edge Function (Deno). Despliegue:
//   supabase functions deploy super-search --no-verify-jwt
// Reutiliza los adaptadores de /shared (se copian al desplegar con `npm run sync:edge`).
import { handleSearchRequest } from '../_shared/supermarkets/handler.ts';

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, OPTIONS',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const url = new URL(req.url);
  const r = await handleSearchRequest(url.searchParams, fetch);
  return new Response(JSON.stringify(r.body), {
    status: r.status,
    headers: { ...cors, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=3600' },
  });
});

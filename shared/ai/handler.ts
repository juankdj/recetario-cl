import Anthropic from '@anthropic-ai/sdk';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from '../publicConfig.ts';
import { AiError, classifyRecipe, importRecipe, planWeek, suggestSubstitutes, type ImportInput } from './tasks.ts';

export interface AiDeps {
  apiKey?: string;
  /** Correos autorizados separados por coma (vacío = cualquier usuario con sesión). */
  allowedEmails?: string;
  fetchFn?: typeof fetch;
  client?: Anthropic;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

/** Verifica el token de sesión de Supabase y devuelve el correo del usuario. */
async function authenticate(req: Request, fetchFn: typeof fetch): Promise<string> {
  const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) throw new AiError('Inicia sesión (en Ajustes) para usar el asistente.', 401);
  const res = await fetchFn(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SUPABASE_PUBLISHABLE_KEY, authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new AiError('Tu sesión expiró. Vuelve a entrar en Ajustes.', 401);
  const user = (await res.json()) as { email?: string };
  if (!user.email) throw new AiError('Sesión inválida.', 401);
  return user.email.toLowerCase();
}

export async function handleAiRequest(req: Request, deps: AiDeps): Promise<Response> {
  const fetchFn = deps.fetchFn ?? fetch;
  try {
    if (req.method !== 'POST') throw new AiError('Método no permitido', 405);
    const email = await authenticate(req, fetchFn);
    const allowed = (deps.allowedEmails ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
    if (allowed.length && !allowed.includes(email)) throw new AiError('Tu cuenta no tiene acceso al asistente.', 403);
    if (!deps.client && !deps.apiKey) throw new AiError('Falta configurar ANTHROPIC_API_KEY en el servidor.', 503);
    const client = deps.client ?? new Anthropic({ apiKey: deps.apiKey, timeout: 55_000, maxRetries: 1 });

    const body = (await req.json().catch(() => null)) as { task?: string; input?: any } | null;
    if (!body?.task) throw new AiError('Solicitud inválida.');
    const input = body.input ?? {};
    switch (body.task) {
      case 'import': {
        const kind = input.kind;
        if (kind === 'image' && typeof input.data === 'string' && /^image\/(jpeg|png|webp)$/.test(input.mediaType)) {
          if (input.data.length > 6_000_000) throw new AiError('La foto es muy grande.');
          return json(200, await importRecipe(client, { kind, mediaType: input.mediaType, data: input.data }, fetchFn));
        }
        if ((kind === 'text' && typeof input.text === 'string') || (kind === 'url' && typeof input.url === 'string')) {
          return json(200, await importRecipe(client, input as ImportInput, fetchFn));
        }
        throw new AiError('Falta el contenido a importar.');
      }
      case 'classify':
        if (typeof input.name !== 'string' || !Array.isArray(input.ingredients)) throw new AiError('Receta inválida.');
        return json(200, await classifyRecipe(client, input));
      case 'substitutes':
        if (typeof input.ingredient !== 'string' || !input.ingredient.trim()) throw new AiError('Indica el ingrediente.');
        return json(200, await suggestSubstitutes(client, input));
      case 'plan':
        if (!Array.isArray(input.recipes)) throw new AiError('Faltan recetas.');
        return json(200, await planWeek(client, { ...input, days: Math.min(14, Math.max(1, Number(input.days) || 7)) }));
      default:
        throw new AiError('Tarea desconocida.');
    }
  } catch (e) {
    if (e instanceof AiError) return json(e.status, { error: e.message });
    if (e instanceof Anthropic.RateLimitError) return json(429, { error: 'El asistente está ocupado; intenta en un minuto.' });
    if (e instanceof Anthropic.AuthenticationError) return json(503, { error: 'La clave de la API de Claude no es válida.' });
    if (e instanceof Anthropic.APIConnectionTimeoutError) return json(504, { error: 'El asistente tardó demasiado; intenta de nuevo.' });
    if (e instanceof Anthropic.APIError) return json(502, { error: `Error del asistente (${e.status ?? 'sin estado'}).` });
    console.error(e);
    return json(500, { error: 'Error inesperado.' });
  }
}

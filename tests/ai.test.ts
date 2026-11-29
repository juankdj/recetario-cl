import { describe, expect, it, vi } from 'vitest';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import type Anthropic from '@anthropic-ai/sdk';
import { handleAiRequest } from '../shared/ai/handler.ts';
import { Classification, extractRecipeContent, ImportedRecipe, planSchema, readPage, Substitutes, TAG_IDS } from '../shared/ai/tasks.ts';

const supabaseOk = (email = 'yo@correo.cl') =>
  vi.fn(async (url: string) => {
    if (url.includes('/auth/v1/user')) return new Response(JSON.stringify({ email }), { status: 200 });
    return new Response('<html><title>Receta</title><script type="application/ld+json">{"@type":"Recipe","name":"Queque"}</script></html>');
  }) as unknown as typeof fetch;

function fakeClient(parsed: unknown, stop_reason = 'end_turn') {
  const parse = vi.fn(async () => ({ stop_reason, parsed_output: parsed }));
  return { client: { beta: { messages: { parse } } } as unknown as Anthropic, parse };
}

const req = (body: unknown, token: string | null = 'tok') =>
  new Request('https://x/api/ai', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });

describe('esquemas', () => {
  it('se convierten a formato de salida estructurada', () => {
    for (const s of [ImportedRecipe, Classification, Substitutes, planSchema(['a', 'b'])]) {
      expect(() => betaZodOutputFormat(s)).not.toThrow();
    }
    expect(TAG_IDS).toContain('proteina:pollo');
    expect(TAG_IDS.some((t) => t.startsWith('tiempo:'))).toBe(false);
  });
});

describe('endpoint /api/ai', () => {
  it('exige sesión', async () => {
    const r = await handleAiRequest(req({ task: 'classify' }, null), { apiKey: 'k', fetchFn: supabaseOk() });
    expect(r.status).toBe(401);
  });

  it('respeta la lista de correos autorizados', async () => {
    const { client } = fakeClient({ tags: [] });
    const r = await handleAiRequest(req({ task: 'classify', input: { name: 'x', ingredients: [], steps: [] } }), {
      client, allowedEmails: 'otra@correo.cl', fetchFn: supabaseOk(),
    });
    expect(r.status).toBe(403);
  });

  it('clasifica y usa el modelo, fallbacks y salida estructurada', async () => {
    const { client, parse } = fakeClient({ tags: ['proteina:pollo'] });
    const r = await handleAiRequest(req({ task: 'classify', input: { name: 'Pollo arvejado', ingredients: ['pollo'], steps: ['cocinar'] } }), {
      client, allowedEmails: 'YO@correo.cl', fetchFn: supabaseOk(),
    });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ tags: ['proteina:pollo'] });
    const params = (parse.mock.calls[0] as unknown[])[0] as Record<string, any>;
    expect(params.model).toBe('claude-opus-5-5');
    expect(params.fallbacks).toBe('default');
    expect(params.betas).toContain('server-side-fallback-2026-07-01');
    expect(params.output_config.effort).toBe('low');
    expect(params.output_config.format).toBeTruthy();
    expect(params.thinking).toBeUndefined();
  });

  it('importa desde un link usando el JSON-LD de la página', async () => {
    const { client, parse } = fakeClient({ isRecipe: true, problem: null, recipe: {} });
    const r = await handleAiRequest(req({ task: 'import', input: { kind: 'url', url: 'https://recetas.cl/queque' } }), { client, fetchFn: supabaseOk() });
    expect(r.status).toBe(200);
    const text = JSON.stringify((parse.mock.calls[0] as unknown[])[0]);
    expect(text).toContain('JSON-LD');
    expect(text).toContain('Queque');
  });

  it('informa rechazos del modelo', async () => {
    const { client } = fakeClient(null, 'refusal');
    const r = await handleAiRequest(req({ task: 'substitutes', input: { ingredient: 'azafrán' } }), { client, fetchFn: supabaseOk() });
    expect(r.status).toBe(422);
  });

  it('avisa si falta la clave de la API', async () => {
    const r = await handleAiRequest(req({ task: 'substitutes', input: { ingredient: 'x' } }), { fetchFn: supabaseOk() });
    expect(r.status).toBe(503);
  });
});

describe('lectura de páginas', () => {
  it('no abre direcciones internas', async () => {
    const f = vi.fn() as unknown as typeof fetch;
    for (const u of ['http://localhost/x', 'http://169.254.169.254/latest', 'file:///etc/passwd', 'http://[::1]/']) {
      await expect(readPage(u, f)).rejects.toThrow();
    }
    expect(f).not.toHaveBeenCalled();
  });
  it('sin JSON-LD extrae el texto visible', () => {
    const t = extractRecipeContent('<html><title>Kuchen</title><script>var x=1</script><p>2 tazas de harina</p><li>Hornear 40 min</li></html>');
    expect(t).toContain('2 tazas de harina');
    expect(t).not.toContain('var x');
  });
});

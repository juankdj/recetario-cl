// Vercel Function (Node): /api/ai — funciones de IA con la API de Claude.
// Variables de entorno en Vercel: ANTHROPIC_API_KEY (obligatoria) y AI_ALLOWED_EMAILS (recomendada).
import { handleAiRequest } from '../shared/ai/handler.ts';

export function POST(req: Request): Promise<Response> {
  return handleAiRequest(req, {
    apiKey: process.env.ANTHROPIC_API_KEY,
    allowedEmails: process.env.AI_ALLOWED_EMAILS,
  });
}

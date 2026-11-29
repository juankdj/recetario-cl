import { supabase } from '../sync/supabase.ts';
import type { ImportedRecipe } from '../../shared/ai/tasks.ts';
import type { Recipe } from '../domain/types.ts';
import { formatIngredient } from '../domain/units.ts';

export type { ImportedRecipe };
export interface SubstituteResult {
  substitutes: { name: string; howMuch: string; notes: string; whereToBuy: string }[];
  tip: string | null;
}
export interface PlanResult {
  days: { day: string; recipeId: string; reason: string }[];
  summary: string;
}

function aiUrl() {
  try {
    const custom = localStorage.getItem('aiApi');
    if (custom) return custom;
  } catch { /* sin storage */ }
  return '/api/ai';
}

export async function callAi<T>(task: 'import' | 'classify' | 'substitutes' | 'plan', input: unknown): Promise<T> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) throw new Error('El asistente necesita conexión a internet.');
  const token = (await supabase?.auth.getSession())?.data.session?.access_token;
  if (!token) throw new Error('Inicia sesión en Ajustes → Respaldo en la nube para usar el asistente.');
  let res: Response;
  try {
    res = await fetch(aiUrl(), {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ task, input }),
    });
  } catch {
    throw new Error('No se pudo conectar con el asistente.');
  }
  const body = await res.json().catch(() => ({ error: `El asistente respondió ${res.status}.` }));
  if (!res.ok) throw new Error(body.error ?? `Error ${res.status}`);
  return body as T;
}

/** Convierte la respuesta de importación en un borrador para el editor de recetas. */
export function importedToDraft(r: ImportedRecipe['recipe']): Partial<Recipe> {
  return {
    name: r.name,
    description: r.description,
    emoji: r.emoji,
    servings: r.servings || 4,
    prepMin: r.prepMin || 0,
    cookMin: r.cookMin || 0,
    difficulty: r.difficulty,
    tags: r.tags,
    ingredients: r.ingredients.map((i) => ({
      qty: i.qty ?? undefined,
      unit: i.unit as Recipe['ingredients'][number]['unit'],
      name: i.name,
      group: i.group ?? undefined,
      note: i.note ?? undefined,
    })),
    steps: r.steps.map((s) => ({ text: s.text, timerMin: s.timerMin ?? undefined })),
  };
}

export function recipeForAi(r: Pick<Recipe, 'name' | 'description' | 'ingredients' | 'steps' | 'prepMin' | 'cookMin'>) {
  return {
    name: r.name,
    description: r.description,
    prepMin: r.prepMin,
    cookMin: r.cookMin,
    ingredients: r.ingredients.filter((i) => i.name.trim()).map((i) => { const f = formatIngredient(i); return [f.qty, f.text].filter(Boolean).join(' '); }),
    steps: r.steps.map((s) => s.text).filter(Boolean),
  };
}

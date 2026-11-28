import type { Recipe } from './types.ts';
import { fold, matchIngredient } from './ingredients.ts';

/** Clasificación por reglas (sin IA): sugiere etiquetas a partir de ingredientes y pasos. */
export function suggestTags(r: Pick<Recipe, 'ingredients' | 'steps' | 'name'>): string[] {
  const keys = new Set(r.ingredients.map((i) => i.key ?? matchIngredient(i.name)?.key).filter(Boolean) as string[]);
  const text = fold([r.name, ...r.steps.map((s) => s.text)].join(' '));
  const out = new Set<string>();
  const any = (...k: string[]) => k.some((x) => keys.has(x));

  const PROT: [string, string[]][] = [
    ['vacuno', ['carne-molida', 'carne-pino', 'osobuco', 'tapapecho', 'lomo-liso', 'churrasco']],
    ['cerdo', ['costillar-cerdo', 'tocino']],
    ['pollo', ['pollo-trutro', 'pollo-pechuga', 'pollo-entero']],
    ['pavo', ['pavo-pechuga', 'pavo-entero']],
    ['cordero', ['cordero-pierna']],
    ['pescado', ['merluza', 'salmon']],
    ['mariscos', ['machas', 'choritos', 'almejas', 'mariscos-mix', 'camarones']],
    ['legumbres', ['lentejas', 'garbanzos', 'porotos', 'porotos-granados']],
    ['tofu', ['tofu']],
  ];
  for (const [p, ks] of PROT) if (any(...ks)) out.add(`proteina:${p}`);
  const meat = PROT.slice(0, 7).some(([, ks]) => any(...ks));
  if (!meat && !out.has('proteina:legumbres') && !out.has('proteina:tofu')) out.add(any('huevo') ? 'proteina:huevo' : 'proteina:sin-animal');

  const dairy = any('leche', 'crema', 'mantequilla', 'queso-mantecoso', 'queso-parmesano', 'queso-crema', 'manjar', 'leche-condensada', 'leche-evaporada');
  if (!meat) out.add('dieta:vegetariana');
  if (!meat && !dairy && !any('huevo')) out.add('dieta:vegana');
  if (!dairy) out.add('dieta:sin-lactosa');
  if (!any('harina', 'harina-ppp', 'fideos', 'pan-frica', 'marraqueta', 'semola', 'avena', 'mote')) out.add('dieta:sin-gluten');

  if (/\bhorno\b|hornea/.test(text)) out.add('metodo:horno');
  if (/airfryer|freidora de aire/.test(text)) out.add('metodo:airfryer');
  if (/olla a presion/.test(text)) out.add('metodo:presion');
  if (/parrilla|brasas|asador/.test(text)) out.add('metodo:parrilla');
  if (/sarten|saltea|frie\b|freir/.test(text)) out.add('metodo:sarten');
  if (/\bolla\b|hierve|cocina tapado|caldo/.test(text) && !out.has('metodo:presion')) out.add('metodo:olla');
  if (!/horno|hornea|sarten|olla|hierv|frie|cocina|cuece|dora|asa|parrilla|airfryer|microondas/.test(text)) out.add('metodo:sin-coccion');

  if (/\b(sopa|caldo|crema de|cazuela|consome)\b/.test(fold(r.name))) out.add('tipo:sopa');
  if (/\bensalada\b/.test(fold(r.name))) out.add('tipo:ensalada');
  const sweet = any('azucar', 'manjar', 'leche-condensada', 'chocolate', 'cacao', 'azucar-flor') && !meat;
  if (sweet) out.add('tipo:postre');
  if (/\b(kuchen)\b/.test(fold(r.name))) out.add('postre:kuchenes');
  if (/\b(queque|torta|bizcocho)\b/.test(fold(r.name))) out.add('postre:queques');
  if (/\b(galleta|galletas)\b/.test(fold(r.name))) out.add('postre:galletas');
  if (/\b(helado)\b/.test(fold(r.name))) out.add('postre:helados');
  if (/\b(mousse|flan|leche asada|semola)\b/.test(fold(r.name))) out.add('postre:frios');
  return [...out];
}

import type { RecipeIngredient, Unit } from './types.ts';
import { fold, matchIngredient } from './ingredients.ts';

const UNIT_WORDS: [RegExp, Unit][] = [
  [/^(kg|kilo|kilos|kilogramos?)$/, 'kg'],
  [/^(g|gr|grs|gramos?)$/, 'g'],
  [/^(ml|cc|mililitros?)$/, 'ml'],
  [/^(l|lt|lts|litros?)$/, 'l'],
  [/^(cda|cdas|cucharadas?)$/, 'cda'],
  [/^(cdta|cdtas|cucharaditas?)$/, 'cdta'],
  [/^(taza|tazas)$/, 'taza'],
  [/^(diente|dientes)$/, 'diente'],
  [/^(pizca|pizcas)$/, 'pizca'],
  [/^(atado|atados)$/, 'atado'],
  [/^(rama|ramas|ramita|ramitas)$/, 'rama'],
  [/^(lata|latas|tarro|tarros)$/, 'lata'],
  [/^(sobre|sobres)$/, 'sobre'],
  [/^(hoja|hojas)$/, 'hoja'],
  [/^(unidad|unidades|un|u)$/, 'un'],
];

const FRAC: Record<string, number> = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };

/**
 * "2 tazas de harina" → { qty: 2, unit: 'taza', name: 'harina', key: 'harina' }
 * "1 1/2 kg de papas" → 1.5 kg ; "sal a gusto" → al_gusto
 */
export function parseIngredientLine(line: string): RecipeIngredient | null {
  let s = line.trim().replace(/^[-•*·]\s*/, '');
  if (!s) return null;
  if (/a(l)? gusto/i.test(s)) {
    const name = s.replace(/,?\s*a(l)? gusto/i, '').trim();
    return { name, unit: 'al_gusto', key: matchIngredient(name)?.key };
  }
  let qty: number | undefined;
  let m: RegExpMatchArray | null;
  if ((m = s.match(/^(\d+)\s+(\d+)\/(\d+)\s*/))) {
    qty = Number(m[1]) + Number(m[2]) / Number(m[3]); // "1 1/2"
    s = s.slice(m[0].length);
  } else if ((m = s.match(/^(\d+)\/(\d+)\s*/))) {
    qty = Number(m[1]) / Number(m[2]); // "1/2"
    s = s.slice(m[0].length);
  } else if ((m = s.match(/^(\d+(?:[.,]\d+)?)\s*([½¼¾⅓⅔])?\s*/))) {
    qty = Number(m[1].replace(',', '.')) + (m[2] ? FRAC[m[2]] : 0); // "2", "1,5", "1½"
    s = s.slice(m[0].length);
  } else if ((m = s.match(/^([½¼¾⅓⅔])\s*/))) {
    qty = FRAC[m[1]];
    s = s.slice(m[0].length);
  } else if (/^(un|una)\s/i.test(s)) {
    qty = 1;
    s = s.replace(/^(un|una)\s/i, '');
  } else if (/^media\s/i.test(s)) {
    qty = 0.5;
    s = s.replace(/^media\s/i, '');
  }
  let unit: Unit = 'un';
  const first = fold(s.split(/\s+/)[0] ?? '');
  const u = UNIT_WORDS.find(([re]) => re.test(first));
  if (u && qty != null) {
    unit = u[1];
    s = s.split(/\s+/).slice(1).join(' ');
  }
  s = s.replace(/^de\s+/i, '').trim();
  let note: string | undefined;
  const paren = s.match(/\(([^)]+)\)/);
  if (paren) {
    note = paren[1];
    s = s.replace(paren[0], '').trim();
  }
  const comma = s.indexOf(',');
  if (comma > 0) {
    note = [note, s.slice(comma + 1).trim()].filter(Boolean).join(', ');
    s = s.slice(0, comma).trim();
  }
  if (!s) return null;
  return { qty, unit: qty == null ? 'al_gusto' : unit, name: s, key: matchIngredient(s)?.key, note };
}

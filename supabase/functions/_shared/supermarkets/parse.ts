import type { BaseUnit } from './types.ts';

/** "$5.490" → 5490 ; "$1.090/Litro" → 1090 */
export function parseClp(s: string | undefined | null): number | undefined {
  if (!s) return undefined;
  const m = String(s).match(/\$?\s*([\d.]+(?:,\d+)?)/);
  if (!m) return undefined;
  const n = Number(m[1].replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

/**
 * Extrae el contenido del envase desde el nombre del producto.
 * "Palta Hass Malla 1 kg" → 1000 g ; "Leche 1 L" → 1000 ml ; "Ajo 3 un." → 3 un
 * "Pack 6 x 350 ml" → 2100 ml
 */
export function parsePack(name: string): { amount: number; unit: BaseUnit } | undefined {
  const s = name.toLowerCase().replace(/,/g, '.');
  const mult = s.match(/(\d+)\s*x\s*(\d+(?:\.\d+)?)\s*(kg|g|gr|grs|ml|cc|l|lt|lts|litros?)\b/);
  if (mult) {
    const base = toBase(Number(mult[2]), mult[3]);
    if (base) return { amount: base.amount * Number(mult[1]), unit: base.unit };
  }
  // la última coincidencia suele ser el formato ("Leche Entera Natural Caja 1 l 1 L")
  const re = /(\d+(?:\.\d+)?)\s*(kg|kilos?|g|gr|grs|gramos|ml|cc|l|lt|lts|litros?|un|unid|unidades|u)\b\.?/g;
  let last: RegExpExecArray | null = null;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) last = m;
  if (!last) return undefined;
  return toBase(Number(last[1]), last[2]);
}

function toBase(n: number, u: string): { amount: number; unit: BaseUnit } | undefined {
  if (!Number.isFinite(n) || n <= 0) return undefined;
  if (/^(kg|kilo|kilos)$/.test(u)) return { amount: n * 1000, unit: 'g' };
  if (/^(g|gr|grs|gramos)$/.test(u)) return { amount: n, unit: 'g' };
  if (/^(ml|cc)$/.test(u)) return { amount: n, unit: 'ml' };
  if (/^(l|lt|lts|litro|litros)$/.test(u)) return { amount: n * 1000, unit: 'ml' };
  if (/^(un|unid|unidades|u)$/.test(u)) return { amount: n, unit: 'un' };
  return undefined;
}

export function normUnitLabel(u: string | undefined): 'kg' | 'l' | 'un' | undefined {
  if (!u) return undefined;
  const s = u.toLowerCase();
  if (s.startsWith('kg') || s === 'kilo') return 'kg';
  if (s.startsWith('l')) return 'l';
  if (s === 'un' || s === 'ea' || s.startsWith('unid')) return 'un';
  return undefined;
}

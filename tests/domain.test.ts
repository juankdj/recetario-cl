import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { parseJumboHtml } from '../shared/supermarkets/jumbo.ts';
import { parseLiderHtml } from '../shared/supermarkets/lider.ts';
import { parsePack, parseClp } from '../shared/supermarkets/parse.ts';
import { searchTermFor, matchIngredient } from '../src/domain/ingredients.ts';
import { formatIngredient, toBase, refCost } from '../src/domain/units.ts';
import { seasonFor } from '../src/domain/tags.ts';
import { matches } from '../src/lib/filters.ts';
import { consolidate, pickBest, planPurchase, relevance, recipeRefCost } from '../src/lib/shopping.ts';
import { SEED_RECIPES } from '../src/data/seed.ts';
import { DIM_BY_ID } from '../src/domain/tags.ts';

const fx = (f: string) => readFileSync(new URL(`./fixtures/${f}`, import.meta.url), 'utf8');

describe('adaptadores', () => {
  it('Jumbo: lee productos del payload RSC', () => {
    const ps = parseJumboHtml(fx('jumbo-palta.html'));
    expect(ps.length).toBeGreaterThan(5);
    const malla = ps.find((p) => p.name === 'Palta Hass Malla 1 kg')!;
    expect(malla).toMatchObject({ store: 'jumbo', price: 2490, listPrice: 3550, onSale: true, unitPriceUnit: 'kg', pack: { amount: 1000, unit: 'g' } });
    expect(malla.url).toBe('https://www.jumbo.cl/palta-hass-jumbo-malla-1-kg/p');
    const granel = ps.find((p) => p.name.includes('Aprox'))!;
    expect(granel.soldByWeight).toBe(true);
    expect(granel.pack).toEqual({ amount: 500, unit: 'g' });
  });
  it('Líder: lee __NEXT_DATA__', () => {
    const ps = parseLiderHtml(fx('lider-palta.html'));
    expect(ps.length).toBeGreaterThan(5);
    const p = ps.find((x) => x.name === 'Palta Hass Malla. 700 g')!;
    expect(p).toMatchObject({ store: 'lider', price: 2490, unitPrice: 3557, unitPriceUnit: 'kg', pack: { amount: 700, unit: 'g' } });
    expect(p.url.startsWith('https://www.lider.cl/ip/')).toBe(true);
  });
  it('Líder: error claro si hay captcha', () => {
    expect(() => parseLiderHtml('<html>px-captcha</html>')).toThrow(/captcha/);
  });
});

describe('parseo', () => {
  it('formatos', () => {
    expect(parsePack('Leche Entera Natural Caja 1 l 1 L')).toEqual({ amount: 1000, unit: 'ml' });
    expect(parsePack('Ajo 3 un.')).toEqual({ amount: 3, unit: 'un' });
    expect(parsePack('Cerveza pack 6 x 350 ml')).toEqual({ amount: 2100, unit: 'ml' });
    expect(parsePack('Harina 1,5 kg')).toEqual({ amount: 1500, unit: 'g' });
    expect(parseClp('$5.490/KG')).toBe(5490);
  });
});

describe('normalización', () => {
  it('términos de búsqueda', () => {
    expect(searchTermFor('2 dientes de ajo')).toBe('ajo');
    expect(searchTermFor('pechuga de pollo deshuesada')).toBe('pechuga pollo');
    expect(searchTermFor('ají de color')).toBe('aji de color');
    expect(searchTermFor('cebolla morada')).toBe('cebolla morada');
    expect(searchTermFor('quinoa roja lavada')).toBe('quinoa roja lavada');
    expect(matchIngredient('palta')?.key).toBe('palta');
  });
  it('unidades', () => {
    expect(toBase(2, 'diente', matchIngredient('ajo'))).toEqual({ amount: 10, unit: 'g' });
    expect(toBase(1, 'taza', matchIngredient('harina'))).toEqual({ amount: 132, unit: 'g' });
    expect(toBase(0.5, 'taza', matchIngredient('leche'))).toEqual({ amount: 120, unit: 'ml' });
    expect(formatIngredient({ qty: 0.5, unit: 'taza', name: 'leche' }, 3).qty).toBe('1 ½ tazas');
    expect(refCost({ qty: 1, unit: 'kg', name: 'cebolla', key: 'cebolla' })).toBe(1200);
  });
});

describe('compras', () => {
  const jumbo = parseJumboHtml(fx('jumbo-palta.html'));
  it('300 g de un envase de 1 kg', () => {
    const p = jumbo.find((x) => x.name === 'Palta Hass Malla 1 kg')!;
    const plan = planPurchase({ amount: 300, unit: 'g' }, p, matchIngredient('palta'));
    expect(plan.packs).toBe(1);
    expect(plan.realCost).toBe(2490);
    expect(Math.round(plan.usedCost)).toBe(747);
    expect(plan.explain).toMatch(/300 g.*1 kg/);
  });
  it('no confunde palta con aceite de palta', () => {
    expect(relevance('Aceite de Palta Razeto 500 ml', 'palta hass')).toBeLessThan(1);
    const best = pickBest(jumbo, 'palta hass', { amount: 400, unit: 'g' }, matchIngredient('palta'))!;
    expect(best.product.name.toLowerCase().startsWith('palta')).toBe(true);
  });
  it('consolida ingredientes repetidos y respeta despensa', () => {
    const a = SEED_RECIPES.find((r) => r.id === 'pastel-de-choclo')!;
    const b = SEED_RECIPES.find((r) => r.id === 'charquican')!;
    const lines = consolidate([{ recipe: a, factor: 1 }, { recipe: b, factor: 1 }], new Set(['sal']));
    const cebolla = lines.find((l) => l.id === 'cebolla')!;
    expect(cebolla.needs).toEqual([{ amount: 600, unit: 'g' }]);
    expect(cebolla.fromRecipes.length).toBe(2);
    expect(lines.find((l) => l.id === 'sal')!.inPantry).toBe(true);
  });
});

describe('recetas y filtros', () => {
  it('semilla válida', () => {
    expect(SEED_RECIPES.length).toBeGreaterThanOrEqual(30);
    const ids = new Set<string>();
    for (const r of SEED_RECIPES) {
      expect(ids.has(r.id)).toBe(false);
      ids.add(r.id);
      for (const t of r.tags) {
        const [d, v] = t.split(':');
        expect(DIM_BY_ID[d]?.values.some((x) => x.id === v), `${r.id}: ${t}`).toBe(true);
      }
      for (const ing of r.ingredients) if (ing.key) expect(matchIngredient(ing.name) || ing.key, `${r.id}: ${ing.name}`).toBeTruthy();
      expect(recipeRefCost(r).unknown, r.id).toBe(0);
    }
  });
  it('combina filtros (O dentro de dimensión, Y entre dimensiones)', () => {
    const f = { q: '', tags: ['proteina:pollo', 'estacion:invierno'], favorites: false };
    const res = SEED_RECIPES.filter((r) => matches(r, f));
    expect(res.every((r) => r.tags.includes('proteina:pollo') && r.tags.includes('estacion:invierno'))).toBe(true);
    const quick = SEED_RECIPES.filter((r) => matches(r, { q: '', tags: ['proteina:pollo', 'tiempo:15-30'], favorites: false }));
    expect(quick.map((r) => r.id)).toContain('pollo-merken-airfryer');
    const either = SEED_RECIPES.filter((r) => matches(r, { q: '', tags: ['proteina:pollo', 'proteina:cerdo'], favorites: false }));
    expect(either.length).toBeGreaterThan(2);
  });
  it('estación hemisferio sur', () => {
    expect(seasonFor(new Date(2026, 10, 28))).toBe('primavera');
    expect(seasonFor(new Date(2026, 11, 21))).toBe('verano');
    expect(seasonFor(new Date(2026, 6, 1))).toBe('invierno');
    expect(seasonFor(new Date(2026, 3, 1))).toBe('otono');
  });
});

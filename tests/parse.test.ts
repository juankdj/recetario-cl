import { describe, expect, it } from 'vitest';
import { parseIngredientLine } from '../src/domain/parseIngredient.ts';
import { suggestTags } from '../src/domain/autotag.ts';
import { SEED_RECIPES } from '../src/data/seed.ts';

describe('parseIngredientLine', () => {
  it.each([
    ['2 tazas de harina', { qty: 2, unit: 'taza', name: 'harina', key: 'harina' }],
    ['1/2 kg de papas', { qty: 0.5, unit: 'kg', name: 'papas', key: 'papa' }],
    ['1 1/2 cucharadas de merkén', { qty: 1.5, unit: 'cda', name: 'merkén', key: 'merken' }],
    ['3 dientes de ajo picados', { qty: 3, unit: 'diente', key: 'ajo' }],
    ['½ taza de leche', { qty: 0.5, unit: 'taza', key: 'leche' }],
    ['sal a gusto', { unit: 'al_gusto', name: 'sal', key: 'sal' }],
    ['1 palta, en cubos', { qty: 1, unit: 'un', name: 'palta', note: 'en cubos' }],
  ])('%s', (line, exp) => expect(parseIngredientLine(line)).toMatchObject(exp));
});

describe('autoclasificación por reglas', () => {
  it('detecta proteína y dieta', () => {
    const t = suggestTags(SEED_RECIPES.find((r) => r.id === 'cazuela-de-vacuno')!);
    expect(t).toContain('proteina:vacuno');
    expect(t).not.toContain('dieta:vegetariana');
    const h = suggestTags(SEED_RECIPES.find((r) => r.id === 'hummus-merken')!);
    expect(h).toEqual(expect.arrayContaining(['proteina:legumbres', 'dieta:vegana', 'dieta:sin-gluten']));
  });
});

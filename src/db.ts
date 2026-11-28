import Dexie, { type Table } from 'dexie';
import type {
  CustomTag, PantryItem, PreferredProduct, PriceCacheEntry, Recipe, ShoppingList, UserRecipe,
} from './domain/types.ts';
import { SEED_RECIPES } from './data/seed.ts';
import { DEFAULT_PANTRY } from './domain/ingredients.ts';

export class RecetarioDB extends Dexie {
  recipes!: Table<Recipe, string>;
  userRecipes!: Table<UserRecipe, string>;
  customTags!: Table<CustomTag, string>;
  pantry!: Table<PantryItem, string>;
  priceCache!: Table<PriceCacheEntry, string>;
  preferred!: Table<PreferredProduct, string>;
  lists!: Table<ShoppingList, string>;
  meta!: Table<{ key: string; value: unknown }, string>;

  constructor(name = 'recetario') {
    super(name);
    this.version(1).stores({
      recipes: 'id, name, updatedAt, *tags',
      userRecipes: 'recipeId, favorite',
      customTags: 'id',
      pantry: 'key',
      priceCache: 'id, store, fetchedAt',
      preferred: 'id, ingredientKey, store',
      lists: 'id, createdAt',
      meta: 'key',
    });
  }
}

export const db = new RecetarioDB();

/** Carga las recetas de ejemplo y la despensa la primera vez (y agrega recetas semilla nuevas en actualizaciones). */
export async function ensureSeed(database: RecetarioDB = db) {
  await database.transaction('rw', database.recipes, database.pantry, database.meta, async () => {
    const seeded = (await database.meta.get('seededIds'))?.value as string[] | undefined;
    const known = new Set(seeded ?? []);
    const fresh = SEED_RECIPES.filter((r) => !known.has(r.id));
    if (fresh.length) await database.recipes.bulkPut(fresh);
    await database.meta.put({ key: 'seededIds', value: SEED_RECIPES.map((r) => r.id) });
    if (!seeded) await database.pantry.bulkPut(DEFAULT_PANTRY);
  });
}

export function uid() {
  return crypto.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export async function getUserRecipe(id: string): Promise<UserRecipe> {
  return (await db.userRecipes.get(id)) ?? { recipeId: id, favorite: false, rating: 0, notes: '', cooked: [] };
}

export async function patchUserRecipe(id: string, patch: Partial<UserRecipe>) {
  const cur = await getUserRecipe(id);
  await db.userRecipes.put({ ...cur, ...patch, recipeId: id });
}

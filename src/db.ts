import Dexie, { type Table, type Transaction } from 'dexie';
import type {
  CustomTag, PantryItem, PreferredProduct, PriceCacheEntry, Recipe, ShoppingList, UserRecipe,
} from './domain/types.ts';
import { SEED_RECIPES } from './data/seed.ts';
import { DEFAULT_PANTRY } from './domain/ingredients.ts';

/** Colecciones que se sincronizan con la nube (la caché de precios no). */
export const SYNCED = ['recipes', 'userRecipes', 'customTags', 'pantry', 'preferred', 'lists'] as const;
export type SyncedColl = (typeof SYNCED)[number];

/** Cambio local pendiente de subir. */
export interface PendingChange {
  key: string; // `${coll}|${id}`
  coll: SyncedColl;
  id: string;
  ts: number;
}

export class RecetarioDB extends Dexie {
  recipes!: Table<Recipe, string>;
  userRecipes!: Table<UserRecipe, string>;
  customTags!: Table<CustomTag, string>;
  pantry!: Table<PantryItem, string>;
  priceCache!: Table<PriceCacheEntry, string>;
  preferred!: Table<PreferredProduct, string>;
  lists!: Table<ShoppingList, string>;
  meta!: Table<{ key: string; value: unknown }, string>;
  changes!: Table<PendingChange, string>;
  /** Se llama cuando hay cambios locales nuevos (la sincronización se programa aquí). */
  onLocalChange: (() => void) | null = null;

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
    this.version(2).stores({ changes: 'key, coll' });
    this.installChangeTracking();
  }

  /**
   * Anota cada creación/edición/borrado en las colecciones sincronizadas.
   * Las escrituras hechas dentro de `untracked()` (datos de ejemplo, cambios bajados de la nube) no se anotan.
   */
  private installChangeTracking() {
    const pending = new Map<Transaction, Map<string, PendingChange>>();
    const record = (tx: Transaction, coll: SyncedColl, id: unknown) => {
      if ((tx as unknown as { __untracked?: boolean }).__untracked || id == null) return;
      let m = pending.get(tx);
      if (!m) {
        m = new Map();
        pending.set(tx, m);
        const items = m;
        tx.on('complete', () => {
          pending.delete(tx);
          // se guarda después de la transacción original (no puede escribir otra tabla dentro del hook)
          this.changes.bulkPut([...items.values()]).then(() => this.onLocalChange?.()).catch(() => {});
        });
        tx.on('abort', () => pending.delete(tx));
        tx.on('error', () => pending.delete(tx));
      }
      const key = `${coll}|${String(id)}`;
      m.set(key, { key, coll, id: String(id), ts: Date.now() });
    };
    for (const coll of SYNCED) {
      const t = this.table(coll);
      t.hook('creating', function (pk, _obj, tx) { record(tx, coll, pk); });
      t.hook('updating', function (_mods, pk, _obj, tx) { record(tx, coll, pk); });
      t.hook('deleting', function (pk, _obj, tx) { record(tx, coll, pk); });
    }
  }

  /** Ejecuta escrituras que NO deben subirse a la nube. */
  untracked<T>(tables: Table[], fn: () => Promise<T>): Promise<T> {
    return this.transaction('rw', tables, () => {
      (Dexie.currentTransaction as unknown as { __untracked: boolean }).__untracked = true;
      return fn();
    });
  }
}

export const db = new RecetarioDB();

/** Carga las recetas de ejemplo y la despensa la primera vez (y agrega recetas semilla nuevas en actualizaciones). */
export async function ensureSeed(database: RecetarioDB = db) {
  await database.untracked([database.recipes, database.pantry, database.meta], async () => {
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

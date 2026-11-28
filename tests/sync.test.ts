import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ensureSeed, RecetarioDB } from '../src/db.ts';
import { syncOnce, type Remote, type RemoteDoc, type RemoteRow } from '../src/sync/engine.ts';
import { SEED_RECIPES } from '../src/data/seed.ts';

/** Servidor en memoria con la misma regla que sync_push en SQL: solo reemplaza si el entrante es igual o más nuevo. */
function memoryRemote() {
  const rows = new Map<string, RemoteRow>();
  let clock = 0;
  const remote: Remote = {
    async pull(cursor) {
      return [...rows.values()].filter((r) => cursor == null || r.server_updated_at > cursor).sort((a, b) => a.server_updated_at.localeCompare(b.server_updated_at));
    },
    async push(docs: RemoteDoc[]) {
      for (const d of docs) {
        const key = `${d.coll}|${d.id}`;
        const cur = rows.get(key);
        if (cur && cur.updated_at > d.updated_at) continue;
        rows.set(key, { ...JSON.parse(JSON.stringify(d)), server_updated_at: String(++clock).padStart(10, '0') });
      }
    },
  };
  return { remote, rows };
}

let n = 0;
const settle = () => new Promise((r) => setTimeout(r, 30));
async function device() {
  const d = new RecetarioDB(`test-${++n}`);
  await ensureSeed(d);
  return d;
}
const USER = 'u1';
afterEach(() => vi.restoreAllMocks());

describe('sincronización', () => {
  it('los datos de ejemplo no se marcan como cambios', async () => {
    const a = await device();
    await settle();
    expect(await a.changes.count()).toBe(0);
  });

  it('sube lo propio y otro dispositivo lo recibe; las recetas de ejemplo intactas no se suben', async () => {
    const { remote, rows } = memoryRemote();
    const a = await device();
    await a.recipes.put({ ...SEED_RECIPES[0], id: 'mia', name: 'Receta mía', isSeed: false, updatedAt: Date.now() });
    await a.userRecipes.put({ recipeId: 'cazuela-de-vacuno', favorite: true, rating: 5, notes: 'la mejor', cooked: [] });
    await settle();
    await syncOnce(a, remote, USER);
    expect(rows.has('recipes|mia')).toBe(true);
    expect(rows.has('recipes|cazuela-de-vacuno')).toBe(false);
    expect(await a.changes.count()).toBe(0);

    const b = await device();
    await syncOnce(b, remote, USER);
    expect((await b.recipes.get('mia'))?.name).toBe('Receta mía');
    expect((await b.userRecipes.get('cazuela-de-vacuno'))?.notes).toBe('la mejor');
  });

  it('los borrados se propagan', async () => {
    const { remote } = memoryRemote();
    const a = await device();
    const b = await device();
    await a.lists.put({ id: 'L1', name: 'Semana', createdAt: 1, recipes: [], extras: [], checked: {}, storeMode: 'cheapest' });
    await settle();
    await syncOnce(a, remote, USER);
    await syncOnce(b, remote, USER);
    expect(await b.lists.get('L1')).toBeTruthy();
    await b.lists.delete('L1');
    await b.recipes.delete('pebre'); // receta de ejemplo
    await settle();
    await syncOnce(b, remote, USER);
    await syncOnce(a, remote, USER);
    expect(await a.lists.get('L1')).toBeUndefined();
    expect(await a.recipes.get('pebre')).toBeUndefined();
  });

  it('conflicto: gana el cambio más reciente, sin importar el orden de sincronización', async () => {
    const { remote } = memoryRemote();
    const a = await device();
    const b = await device();
    await syncOnce(a, remote, USER);
    await syncOnce(b, remote, USER);
    const now = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(now + 1000);
    await b.userRecipes.put({ recipeId: 'humitas', favorite: false, rating: 3, notes: 'nueva (B)', cooked: [] });
    await settle();
    vi.spyOn(Date, 'now').mockReturnValue(now);
    await a.userRecipes.put({ recipeId: 'humitas', favorite: false, rating: 1, notes: 'vieja (A)', cooked: [] });
    await settle();
    vi.restoreAllMocks();
    await syncOnce(b, remote, USER); // B sube primero el más nuevo
    await syncOnce(a, remote, USER); // A intenta subir el más viejo: no debe pisarlo
    await syncOnce(b, remote, USER);
    expect((await a.userRecipes.get('humitas'))?.notes).toBe('nueva (B)');
    expect((await b.userRecipes.get('humitas'))?.notes).toBe('nueva (B)');
  });

  it('un dispositivo nuevo no revive lo que se sacó de la despensa en otro', async () => {
    const { remote } = memoryRemote();
    const a = await device();
    await a.pantry.delete('sal');
    await settle();
    await syncOnce(a, remote, USER);
    const b = await device(); // trae "sal" en su despensa por defecto
    expect(await b.pantry.get('sal')).toBeTruthy();
    await syncOnce(b, remote, USER);
    await syncOnce(a, remote, USER);
    expect(await b.pantry.get('sal')).toBeUndefined();
    expect(await a.pantry.get('sal')).toBeUndefined();
  });

  it('los cambios hechos mientras se sincroniza quedan pendientes', async () => {
    const { remote } = memoryRemote();
    const a = await device();
    await a.customTags.put({ id: 'abuela', label: 'De la abuela' });
    await settle();
    const slow: Remote = { ...remote, push: async (d) => { await a.customTags.put({ id: 'abuela', label: 'Receta de la abuela' }); await settle(); return remote.push(d); } };
    await syncOnce(a, slow, USER);
    expect(await a.changes.get('customTags|abuela')).toBeTruthy();
    await syncOnce(a, remote, USER);
    expect(await a.changes.count()).toBe(0);
  });
});

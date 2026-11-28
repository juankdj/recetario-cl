import { SEED_RECIPES } from '../data/seed.ts';
import { SYNCED, type PendingChange, type RecetarioDB, type SyncedColl } from '../db.ts';

/** Documento tal como vive en la nube. */
export interface RemoteDoc {
  coll: SyncedColl;
  id: string;
  data: unknown | null;
  deleted: boolean;
  /** Momento del cambio en el dispositivo (ms). Decide los conflictos. */
  updated_at: number;
}

export interface RemoteRow extends RemoteDoc {
  /** Marca del servidor, usada como cursor para bajar solo lo nuevo. */
  server_updated_at: string;
}

export interface Remote {
  /** Todos los documentos con server_updated_at > cursor, ordenados. */
  pull(cursor: string | null): Promise<RemoteRow[]>;
  /** Sube documentos; el servidor solo reemplaza si el entrante es igual o más nuevo. */
  push(docs: RemoteDoc[]): Promise<void>;
}

export interface SyncResult {
  pulled: number;
  applied: number;
  pushed: number;
}

const SEED_TS = new Map(SEED_RECIPES.map((r) => [r.id, r.updatedAt]));

/**
 * Primera sincronización de este dispositivo con esta cuenta: deja pendiente todo lo local.
 * Usa la fecha real del registro si existe (o 0), así lo que ya está en la nube con fecha más nueva gana.
 * Las recetas de ejemplo sin modificar no se suben; las de ejemplo borradas se suben como borradas.
 */
async function enqueueAll(db: RecetarioDB) {
  const existing = new Set(await db.changes.toCollection().primaryKeys());
  const out: PendingChange[] = [];
  const add = (coll: SyncedColl, id: string, ts: number) => {
    const key = `${coll}|${id}`;
    if (!existing.has(key)) out.push({ key, coll, id, ts });
  };
  for (const coll of SYNCED) {
    const table = db.table(coll);
    const pk = table.schema.primKey.keyPath as string;
    await table.each((obj: Record<string, unknown>) => {
      if (coll === 'recipes' && SEED_TS.get(obj.id as string) === obj.updatedAt) return;
      const ts = typeof obj.updatedAt === 'number' ? obj.updatedAt : typeof obj.savedAt === 'number' ? obj.savedAt : 0;
      add(coll, String(obj[pk]), ts);
    });
  }
  const localIds = new Set(await db.recipes.toCollection().primaryKeys());
  for (const id of SEED_TS.keys()) if (!localIds.has(id)) add('recipes', id, Date.now());
  if (out.length) await db.changes.bulkPut(out);
}

/** Aplica cambios bajados de la nube, salvo cuando hay un cambio local más nuevo pendiente. */
async function applyRemote(db: RecetarioDB, rows: RemoteRow[]): Promise<number> {
  let applied = 0;
  await db.untracked([...SYNCED.map((c) => db.table(c)), db.changes], async () => {
    for (const r of rows) {
      if (!SYNCED.includes(r.coll)) continue;
      const key = `${r.coll}|${r.id}`;
      const local = await db.changes.get(key);
      if (local && local.ts > r.updated_at) continue; // gana lo local; se sube después
      const table = db.table(r.coll);
      if (r.deleted || r.data == null) await table.delete(r.id);
      else await table.put(r.data);
      if (local) await db.changes.delete(key);
      applied++;
    }
  });
  return applied;
}

export async function syncOnce(db: RecetarioDB, remote: Remote, userId: string): Promise<SyncResult> {
  const initKey = `syncInit:${userId}`;
  const cursorKey = `syncCursor:${userId}`;
  if (!(await db.meta.get(initKey))) await enqueueAll(db);

  // 1. Bajar
  const cursor = ((await db.meta.get(cursorKey))?.value as string | undefined) ?? null;
  const rows = await remote.pull(cursor);
  const applied = await applyRemote(db, rows);
  if (rows.length) await db.meta.put({ key: cursorKey, value: rows[rows.length - 1].server_updated_at });

  // 2. Subir
  const pending = await db.changes.toArray();
  const docs: RemoteDoc[] = [];
  for (const c of pending) {
    const data = await db.table(c.coll).get(c.id);
    docs.push({ coll: c.coll, id: c.id, data: data ?? null, deleted: data == null, updated_at: c.ts });
  }
  if (docs.length) await remote.push(docs);
  // borrar solo los pendientes que no cambiaron mientras subíamos
  await db.transaction('rw', db.changes, async () => {
    for (const c of pending) {
      const cur = await db.changes.get(c.key);
      if (cur && cur.ts === c.ts) await db.changes.delete(c.key);
    }
  });

  await db.meta.put({ key: initKey, value: true });
  await db.meta.put({ key: 'lastSyncAt', value: Date.now() });
  return { pulled: rows.length, applied, pushed: docs.length };
}

/** Al cerrar sesión: olvidar cursores, para que otra cuenta parta desde cero. */
export async function resetSyncState(db: RecetarioDB, userId: string) {
  await db.meta.bulkDelete([`syncInit:${userId}`, `syncCursor:${userId}`, 'lastSyncAt']);
}

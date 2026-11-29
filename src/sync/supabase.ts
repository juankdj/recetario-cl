import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Remote, RemoteDoc, RemoteRow } from './engine.ts';
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL as DEFAULT_URL } from '../../shared/publicConfig.ts';

/**
 * Datos públicos del proyecto Supabase (la "anon key" está hecha para ir en la app;
 * la seguridad la dan las políticas RLS de la tabla). Se pueden sobrescribir con
 * las variables de entorno VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY (valores por defecto en shared/publicConfig.ts).
 */
const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || DEFAULT_URL;
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || SUPABASE_PUBLISHABLE_KEY;

export const supabaseConfigured = !!(SUPABASE_URL && SUPABASE_ANON_KEY);

export const supabase: SupabaseClient | null = supabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'recetario-auth' },
    })
  : null;

const PAGE = 500;
/** Tamaño máximo aproximado por envío (las fotos van como dataURL dentro de la receta). */
const MAX_BATCH_BYTES = 1_500_000;

export function supabaseRemote(client: SupabaseClient): Remote {
  return {
    async pull(cursor) {
      const out: RemoteRow[] = [];
      let from = cursor;
      for (;;) {
        let q = client
          .from('sync_docs')
          .select('coll,id,data,deleted,updated_at,server_updated_at')
          .order('server_updated_at', { ascending: true })
          .limit(PAGE);
        if (from) q = q.gt('server_updated_at', from);
        const { data, error } = await q;
        if (error) throw new Error(error.message);
        const rows = (data ?? []) as RemoteRow[];
        out.push(...rows.map((r) => ({ ...r, updated_at: Number(r.updated_at) })));
        if (rows.length < PAGE) return out;
        from = rows[rows.length - 1].server_updated_at;
      }
    },
    async push(docs) {
      let batch: RemoteDoc[] = [];
      let size = 0;
      const send = async () => {
        if (!batch.length) return;
        const { error } = await client.rpc('sync_push', { rows: batch });
        if (error) throw new Error(error.message);
        batch = [];
        size = 0;
      };
      for (const d of docs) {
        const s = JSON.stringify(d).length;
        if (size + s > MAX_BATCH_BYTES) await send();
        batch.push(d);
        size += s;
      }
      await send();
    },
  };
}

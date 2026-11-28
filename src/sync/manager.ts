import { useSyncExternalStore } from 'react';
import type { Session } from '@supabase/supabase-js';
import { db } from '../db.ts';
import { resetSyncState, syncOnce } from './engine.ts';
import { supabase, supabaseRemote } from './supabase.ts';

export interface SyncState {
  configured: boolean;
  email: string | null;
  status: 'idle' | 'syncing' | 'error' | 'offline';
  error?: string;
  lastSyncAt?: number;
  pending: number;
}

let state: SyncState = { configured: !!supabase, email: null, status: 'idle', pending: 0 };
const listeners = new Set<() => void>();
const set = (p: Partial<SyncState>) => {
  state = { ...state, ...p };
  listeners.forEach((l) => l());
};

export function useSyncState(): SyncState {
  return useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => state);
}

let session: Session | null = null;
let running: Promise<void> | null = null;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;

async function refreshPending() {
  set({ pending: await db.changes.count() });
}

/** Sincroniza ahora (si ya hay una en curso, deja otra programada al terminar). */
export function syncNow(): Promise<void> {
  if (!supabase || !session) return Promise.resolve();
  if (running) {
    again = true;
    return running;
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    set({ status: 'offline' });
    return Promise.resolve();
  }
  const client = supabase;
  const userId = session.user.id;
  set({ status: 'syncing', error: undefined });
  running = (async () => {
    try {
      await syncOnce(db, supabaseRemote(client), userId);
      set({ status: 'idle', lastSyncAt: Date.now() });
    } catch (e) {
      set({ status: 'error', error: (e as Error).message });
    } finally {
      running = null;
      await refreshPending();
      if (again) {
        again = false;
        schedule(1000);
      }
    }
  })();
  return running;
}

function schedule(ms = 3000) {
  clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), ms);
}

export async function sendLoginCode(email: string) {
  if (!supabase) throw new Error('Sincronización no configurada');
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: true, emailRedirectTo: `${location.origin}/ajustes` },
  });
  if (error) throw new Error(traducir(error.message));
}

export async function verifyLoginCode(email: string, token: string) {
  if (!supabase) throw new Error('Sincronización no configurada');
  const { error } = await supabase.auth.verifyOtp({ email, token: token.trim(), type: 'email' });
  if (error) throw new Error(traducir(error.message));
}

export async function signOut() {
  if (!supabase) return;
  const uid = session?.user.id;
  await syncNow().catch(() => {});
  await supabase.auth.signOut();
  if (uid) await resetSyncState(db, uid);
}

function traducir(msg: string) {
  if (/rate limit|security purposes/i.test(msg)) return 'Espera un minuto antes de pedir otro código';
  if (/expired|invalid/i.test(msg)) return 'El código no es válido o ya expiró';
  return msg;
}

/** Se llama una vez al iniciar la app. */
export function startSync() {
  void refreshPending();
  db.onLocalChange = () => {
    void refreshPending();
    schedule(3000);
  };
  if (!supabase) return;
  supabase.auth.getSession().then(({ data }) => {
    session = data.session;
    set({ email: session?.user.email ?? null });
    if (session) void syncNow();
  });
  supabase.auth.onAuthStateChange((event, s) => {
    session = s;
    set({ email: s?.user.email ?? null });
    if (event === 'SIGNED_IN') void syncNow();
  });
  db.meta.get('lastSyncAt').then((m) => m && set({ lastSyncAt: m.value as number }));
  window.addEventListener('online', () => void syncNow());
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && schedule(500));
  setInterval(() => document.visibilityState === 'visible' && void syncNow(), 5 * 60 * 1000);
}

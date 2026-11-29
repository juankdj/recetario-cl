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
  /** El usuario abrió el link de "olvidé mi contraseña": falta elegir una nueva. */
  recovering?: boolean;
}

// El link de recuperación trae "type=recovery"; se lee antes de que Supabase limpie la dirección.
const recoveringFromUrl = typeof location !== 'undefined' && /type=recovery/.test(location.hash + location.search);

let state: SyncState = { configured: !!supabase, email: null, status: 'idle', pending: 0, recovering: recoveringFromUrl };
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

function client() {
  if (!supabase) throw new Error('Sincronización no configurada');
  return supabase;
}
const redirectTo = () => `${location.origin}/ajustes`;

/** Crea la cuenta. Devuelve true si hay que confirmar el correo antes de entrar. */
export async function signUp(email: string, password: string): Promise<boolean> {
  const { data, error } = await client().auth.signUp({ email, password, options: { emailRedirectTo: redirectTo() } });
  if (error) throw new Error(traducir(error.message));
  // Supabase no revela si el correo ya existía: en ese caso devuelve un usuario sin identidades
  if (data.user && data.user.identities?.length === 0) throw new Error('Ya existe una cuenta con ese correo: usa «Entrar»');
  return !data.session;
}

export async function signIn(email: string, password: string) {
  const { error } = await client().auth.signInWithPassword({ email, password });
  if (error) throw new Error(traducir(error.message));
}

export async function sendPasswordReset(email: string) {
  const { error } = await client().auth.resetPasswordForEmail(email, { redirectTo: redirectTo() });
  if (error) throw new Error(traducir(error.message));
}

export async function setNewPassword(password: string) {
  const { error } = await client().auth.updateUser({ password });
  if (error) throw new Error(traducir(error.message));
  set({ recovering: false });
}

export async function signOut() {
  if (!supabase) return;
  const uid = session?.user.id;
  await syncNow().catch(() => {});
  await supabase.auth.signOut();
  if (uid) await resetSyncState(db, uid);
}

function traducir(msg: string) {
  if (/invalid login credentials/i.test(msg)) return 'Correo o contraseña incorrectos';
  if (/email not confirmed/i.test(msg)) return 'Primero confirma tu correo con el link que te enviamos';
  if (/already registered/i.test(msg)) return 'Ya existe una cuenta con ese correo: usa «Entrar»';
  if (/password should be at least/i.test(msg)) return 'La contraseña debe tener al menos 6 caracteres';
  if (/same.*password|different from the old/i.test(msg)) return 'La nueva contraseña debe ser distinta a la anterior';
  if (/rate limit|security purposes/i.test(msg)) return 'Demasiados intentos: espera unos minutos e intenta de nuevo';
  if (/failed to fetch|network/i.test(msg)) return 'Sin conexión con el servidor';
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
    if (event === 'PASSWORD_RECOVERY') set({ recovering: true });
    if (event === 'SIGNED_IN') void syncNow();
  });
  db.meta.get('lastSyncAt').then((m) => m && set({ lastSyncAt: m.value as number }));
  window.addEventListener('online', () => void syncNow());
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && schedule(500));
  setInterval(() => document.visibilityState === 'visible' && void syncNow(), 5 * 60 * 1000);
}

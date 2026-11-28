import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db.ts';
import type { CustomTag, UserRecipe } from '../domain/types.ts';

export function useRecipes() {
  return useLiveQuery(() => db.recipes.orderBy('name').toArray(), []) ?? [];
}

export function useUserMap() {
  const all = useLiveQuery(() => db.userRecipes.toArray(), []) ?? [];
  return new Map<string, UserRecipe>(all.map((u) => [u.recipeId, u]));
}

export function useCustomTags(): CustomTag[] {
  return useLiveQuery(() => db.customTags.toArray(), []) ?? [];
}

export function usePantryKeys() {
  const items = useLiveQuery(() => db.pantry.toArray(), []);
  return { items: items ?? [], keys: new Set((items ?? []).map((p) => p.key)), loaded: !!items };
}

export function useTheme() {
  const [theme, setTheme] = useState<'system' | 'light' | 'dark'>(() => {
    try { return (localStorage.getItem('theme') as 'light' | 'dark') || 'system'; } catch { return 'system'; }
  });
  useEffect(() => {
    const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', dark);
    try {
      if (theme === 'system') localStorage.removeItem('theme');
      else localStorage.setItem('theme', theme);
    } catch { /* ignore */ }
  }, [theme]);
  return [theme, setTheme] as const;
}

/** Mantiene la pantalla encendida (Wake Lock API) mientras el componente esté montado. */
export function useWakeLock(enabled = true) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    if (!enabled || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      try {
        lock = await navigator.wakeLock.request('screen');
        if (cancelled) { lock.release(); return; }
        setActive(true);
        lock.addEventListener('release', () => setActive(false));
      } catch { setActive(false); }
    };
    acquire();
    const onVis = () => document.visibilityState === 'visible' && acquire();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      lock?.release().catch(() => {});
    };
  }, [enabled]);
  return active;
}

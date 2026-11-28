import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { X, ChevronLeft, ChevronRight, Timer, List, Sun, Plus, Pause, Play, Trash2 } from 'lucide-react';
import { db, patchUserRecipe, getUserRecipe } from '../db.ts';
import { useWakeLock } from '../lib/hooks.ts';
import { formatIngredient } from '../domain/units.ts';
import { Sheet } from '../components/ui.tsx';

interface RunningTimer {
  id: number;
  label: string;
  totalSec: number;
  endsAt?: number; // si está corriendo
  remainingSec: number; // si está en pausa
  done: boolean;
}

export function CookMode() {
  const { id = '' } = useParams();
  const [sp] = useSearchParams();
  const recipe = useLiveQuery(() => db.recipes.get(id), [id]);
  const [step, setStep] = useState(0);
  const [showIngredients, setShowIngredients] = useState(false);
  const [timers, setTimers] = useState<RunningTimer[]>([]);
  const [now, setNow] = useState(Date.now());
  const [finished, setFinished] = useState(false);
  const wake = useWakeLock(true);
  const touch = useRef<number | null>(null);
  const servings = Number(sp.get('p')) || recipe?.servings || 1;
  const factor = recipe ? servings / recipe.servings : 1;

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  // detecta temporizadores que terminan
  useEffect(() => {
    let rang = false;
    setTimers((ts) => ts.map((t) => {
      if (!t.done && t.endsAt && t.endsAt <= now) { rang = true; return { ...t, done: true, endsAt: undefined, remainingSec: 0 }; }
      return t;
    }));
    if (rang) alarm();
  }, [now]);

  const total = recipe?.steps.length ?? 0;
  const next = () => (step < total - 1 ? setStep(step + 1) : setFinished(true));
  const prev = () => setStep(Math.max(0, step - 1));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') next();
      if (e.key === 'ArrowLeft') prev();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!recipe) return null;
  const cur = recipe.steps[step];

  const addTimer = (min: number, label: string) => {
    unlockAudio();
    setTimers((ts) => [...ts, { id: Date.now(), label, totalSec: min * 60, endsAt: Date.now() + min * 60_000, remainingSec: min * 60, done: false }]);
  };
  const toggleTimer = (tid: number) => setTimers((ts) => ts.map((t) => {
    if (t.id !== tid || t.done) return t;
    if (t.endsAt) return { ...t, endsAt: undefined, remainingSec: Math.max(0, (t.endsAt - Date.now()) / 1000) };
    return { ...t, endsAt: Date.now() + t.remainingSec * 1000 };
  }));
  const removeTimer = (tid: number) => setTimers((ts) => ts.filter((t) => t.id !== tid));

  const markCooked = async () => {
    const u = await getUserRecipe(recipe.id);
    await patchUserRecipe(recipe.id, { cooked: [{ date: Date.now(), servings }, ...u.cooked] });
  };

  return (
    <div
      className="flex min-h-dvh flex-col bg-stone-950 text-stone-50"
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch.current == null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        if (Math.abs(dx) > 70) (dx < 0 ? next : prev)();
        touch.current = null;
      }}
    >
      <header className="flex items-center gap-2 px-4 pb-2 pt-[max(env(safe-area-inset-top),0.75rem)]">
        <Link to={`/receta/${recipe.id}`} className="rounded-full bg-stone-800 p-2.5" aria-label="Salir del modo cocina"><X size={22} /></Link>
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-stone-300">{recipe.name}</div>
          <div className="flex items-center gap-1 text-xs text-stone-500">
            <Sun size={12} className={wake ? 'text-amber-400' : ''} />
            {wake ? 'Pantalla siempre encendida' : 'Tu navegador no permite mantener la pantalla encendida'}
          </div>
        </div>
        <button className="rounded-full bg-stone-800 p-2.5" onClick={() => setShowIngredients(true)} aria-label="Ver ingredientes"><List size={22} /></button>
      </header>

      <div className="flex gap-1 px-4" aria-hidden>
        {recipe.steps.map((_, n) => (
          <button key={n} onClick={() => setStep(n)} className={`h-1.5 flex-1 rounded-full ${n <= step ? 'bg-brand-500' : 'bg-stone-700'}`} />
        ))}
      </div>

      {timers.length > 0 && (
        <div className="flex flex-wrap gap-2 px-4 pt-3">
          {timers.map((t) => {
            const left = t.done ? 0 : t.endsAt ? Math.max(0, (t.endsAt - now) / 1000) : t.remainingSec;
            return (
              <div key={t.id} className={`flex items-center gap-2 rounded-2xl px-3 py-2 ${t.done ? 'animate-pulse bg-rose-600' : 'bg-stone-800'}`}>
                <Timer size={18} />
                <div>
                  <div className="text-xl font-bold tabular-nums leading-none">{t.done ? '¡Listo!' : mmss(left)}</div>
                  <div className="max-w-32 truncate text-[11px] text-stone-300">{t.label}</div>
                </div>
                {!t.done && <button onClick={() => toggleTimer(t.id)} aria-label={t.endsAt ? 'Pausar' : 'Reanudar'} className="p-1">{t.endsAt ? <Pause size={18} /> : <Play size={18} />}</button>}
                <button onClick={() => removeTimer(t.id)} aria-label="Quitar temporizador" className="p-1"><Trash2 size={16} /></button>
              </div>
            );
          })}
        </div>
      )}

      <main className="flex flex-1 flex-col justify-center px-6 py-6">
        {!finished ? (
          <>
            <div className="text-lg font-semibold text-brand-400">Paso {step + 1} de {total}</div>
            <p className="mt-3 text-3xl font-medium leading-snug sm:text-4xl" aria-live="polite">{cur.text}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              {cur.timerMin && (
                <button className="btn bg-brand-600 px-5 py-4 text-lg text-white" onClick={() => addTimer(cur.timerMin!, `Paso ${step + 1}`)}>
                  <Timer size={22} />Temporizador {cur.timerMin} min
                </button>
              )}
              <CustomTimer onStart={(m) => addTimer(m, `Paso ${step + 1} · ${m} min`)} />
            </div>
          </>
        ) : (
          <div className="text-center">
            <div className="text-7xl">🎉</div>
            <p className="mt-4 text-3xl font-bold">¡Buen provecho!</p>
            <div className="mt-6 flex flex-col gap-3">
              <button className="btn bg-brand-600 py-4 text-lg text-white" onClick={async () => { await markCooked(); history.back(); }}>Guardar “lo cociné” y salir</button>
              <button className="btn bg-stone-800 py-4 text-lg" onClick={() => setFinished(false)}>Volver a los pasos</button>
            </div>
          </div>
        )}
      </main>

      {!finished && (
        <footer className="pb-safe grid grid-cols-2 gap-3 px-4 pt-2">
          <button className="btn bg-stone-800 py-5 text-lg disabled:opacity-30" onClick={prev} disabled={step === 0}><ChevronLeft size={26} />Anterior</button>
          <button className="btn bg-brand-600 py-5 text-lg text-white" onClick={next}>{step === total - 1 ? 'Terminar' : 'Siguiente'}<ChevronRight size={26} /></button>
        </footer>
      )}

      <Sheet open={showIngredients} onClose={() => setShowIngredients(false)} title={`Ingredientes (${servings} porciones)`}>
        <ul className="space-y-2 text-lg">
          {recipe.ingredients.map((ing, n) => {
            const f = formatIngredient(ing, factor);
            return <li key={n}><b>{f.qty}</b> {f.text}</li>;
          })}
        </ul>
      </Sheet>
    </div>
  );
}

function CustomTimer({ onStart }: { onStart: (min: number) => void }) {
  const [open, setOpen] = useState(false);
  const [min, setMin] = useState(5);
  if (!open) return <button className="btn bg-stone-800 px-5 py-4 text-lg" onClick={() => setOpen(true)}><Plus size={20} />Otro temporizador</button>;
  return (
    <div className="flex items-center gap-2 rounded-xl bg-stone-800 p-2">
      <button className="px-3 py-2 text-2xl" onClick={() => setMin(Math.max(1, min - 1))} aria-label="Menos minutos">−</button>
      <span className="w-16 text-center text-xl font-bold tabular-nums">{min} min</span>
      <button className="px-3 py-2 text-2xl" onClick={() => setMin(min + 1)} aria-label="Más minutos">+</button>
      <button className="btn bg-brand-600 text-white" onClick={() => { onStart(min); setOpen(false); }}>Iniciar</button>
    </div>
  );
}

function mmss(sec: number) {
  const s = Math.ceil(sec);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}

let ctx: AudioContext | null = null;
function unlockAudio() {
  try { ctx ??= new AudioContext(); ctx.resume(); } catch { /* sin audio */ }
}
function alarm() {
  navigator.vibrate?.([400, 200, 400, 200, 400]);
  try {
    ctx ??= new AudioContext();
    for (let n = 0; n < 3; n++) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = 880;
      o.connect(g); g.connect(ctx.destination);
      const t0 = ctx.currentTime + n * 0.5;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.4, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.4);
      o.start(t0); o.stop(t0 + 0.42);
    }
  } catch { /* sin audio */ }
}

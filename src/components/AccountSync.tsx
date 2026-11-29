import { useState } from 'react';
import { Cloud, CloudOff, RefreshCw, LogOut, AlertTriangle, Eye, EyeOff } from 'lucide-react';
import { sendPasswordReset, setNewPassword, signIn, signOut, signUp, syncNow, useSyncState } from '../sync/manager.ts';
import { ago } from '../lib/prices.ts';

type Mode = 'entrar' | 'crear' | 'olvide';

export function AccountSync() {
  const s = useSyncState();
  const [mode, setMode] = useState<Mode>('entrar');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();

  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true);
    setMsg(undefined);
    try {
      const ok = await fn();
      if (ok) setMsg({ ok: true, text: ok });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  if (!s.configured) {
    return (
      <section className="card space-y-1 p-4">
        <h2 className="flex items-center gap-2 font-display font-bold"><CloudOff size={18} />Sincronización</h2>
        <p className="text-sm text-stone-500">No está configurada en esta versión de la app. Tus datos se guardan solo en este dispositivo.</p>
      </section>
    );
  }

  const passwordInput = (label: string, autoComplete: string) => (
    <div className="relative">
      <input className="input !pr-11" type={show ? 'text' : 'password'} required minLength={6} autoComplete={autoComplete}
        placeholder={label} value={password} onChange={(e) => setPassword(e.target.value)} aria-label={label} />
      <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-stone-500" onClick={() => setShow(!show)} aria-label={show ? 'Ocultar contraseña' : 'Mostrar contraseña'}>
        {show ? <EyeOff size={18} /> : <Eye size={18} />}
      </button>
    </div>
  );
  const feedback = msg && <p className={`text-sm ${msg.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600'}`}>{msg.text}</p>;

  if (s.email && s.recovering) {
    return (
      <section className="card space-y-3 p-4">
        <h2 className="font-display font-bold">Elige una contraseña nueva</h2>
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); run(async () => { await setNewPassword(password); setPassword(''); return 'Contraseña actualizada'; }); }}>
          {passwordInput('Contraseña nueva (mín. 6 caracteres)', 'new-password')}
          <button className="btn-primary w-full" disabled={busy}>Guardar contraseña</button>
        </form>
        {feedback}
      </section>
    );
  }

  if (s.email) {
    return (
      <section className="card space-y-3 p-4">
        <h2 className="flex items-center gap-2 font-display font-bold"><Cloud size={18} />Cuenta y sincronización</h2>
        <p className="text-sm">Conectado como <b>{s.email}</b>. Tus recetas, notas, despensa y listas se guardan en la nube y se sincronizan con tus otros dispositivos.</p>
        <p className="text-sm text-stone-500">
          {s.status === 'syncing' ? 'Sincronizando…'
            : s.status === 'offline' ? 'Sin conexión: se sincroniza al volver internet.'
            : s.lastSyncAt ? `Última sincronización ${ago(s.lastSyncAt)}.` : 'Aún no se ha sincronizado.'}
          {s.pending > 0 && s.status !== 'syncing' && ` ${s.pending} ${s.pending === 1 ? 'cambio pendiente' : 'cambios pendientes'}.`}
        </p>
        {s.status === 'error' && (
          <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-900/20 dark:text-amber-200">
            <AlertTriangle size={16} className="mt-0.5 shrink-0" />No se pudo sincronizar: {s.error}. Tus cambios siguen guardados en este dispositivo.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <button className="btn-soft" disabled={s.status === 'syncing'} onClick={() => syncNow()}>
            <RefreshCw size={16} className={s.status === 'syncing' ? 'animate-spin' : ''} />Sincronizar ahora
          </button>
          <button className="btn-ghost" onClick={() => confirm('¿Cerrar sesión? Tus datos se mantienen en este dispositivo.') && run(signOut)}>
            <LogOut size={16} />Cerrar sesión
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="card space-y-3 p-4">
      <h2 className="flex items-center gap-2 font-display font-bold"><Cloud size={18} />Respaldo en la nube</h2>
      <p className="text-sm text-stone-500">Crea una cuenta para respaldar tus recetas y usarlas en tus otros dispositivos.</p>
      {mode !== 'olvide' && (
        <div className="grid grid-cols-2 rounded-xl bg-stone-200/60 p-1 text-sm font-semibold dark:bg-stone-800">
          {(['entrar', 'crear'] as const).map((m) => (
            <button key={m} type="button" onClick={() => { setMode(m); setMsg(undefined); }} className={`rounded-lg py-2 ${mode === m ? 'bg-white shadow-sm dark:bg-stone-950' : 'text-stone-500'}`}>
              {m === 'entrar' ? 'Entrar' : 'Crear cuenta'}
            </button>
          ))}
        </div>
      )}
      <form className="space-y-2" onSubmit={(e) => {
        e.preventDefault();
        const em = email.trim();
        if (mode === 'entrar') run(() => signIn(em, password));
        else if (mode === 'crear') run(async () => (await signUp(em, password)) ? `Te enviamos un correo a ${em}. Abre el link para confirmar tu cuenta y luego vuelve aquí y toca «Entrar».` : undefined);
        else run(async () => { await sendPasswordReset(em); return `Si existe una cuenta con ${em}, te llegará un correo con un link para elegir una contraseña nueva.`; });
      }}>
        <input className="input" type="email" required autoComplete="email" placeholder="tu@correo.cl" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Correo" />
        {mode !== 'olvide' && passwordInput(mode === 'crear' ? 'Contraseña (mín. 6 caracteres)' : 'Contraseña', mode === 'crear' ? 'new-password' : 'current-password')}
        <button className="btn-primary w-full" disabled={busy}>
          {busy ? 'Un momento…' : mode === 'entrar' ? 'Entrar' : mode === 'crear' ? 'Crear cuenta' : 'Enviar link'}
        </button>
      </form>
      {feedback}
      <button type="button" className="text-sm text-brand-700 dark:text-brand-400" onClick={() => { setMode(mode === 'olvide' ? 'entrar' : 'olvide'); setMsg(undefined); }}>
        {mode === 'olvide' ? 'Volver' : 'Olvidé mi contraseña'}
      </button>
    </section>
  );
}

import { useState } from 'react';
import { Cloud, CloudOff, RefreshCw, LogOut, Mail, AlertTriangle } from 'lucide-react';
import { sendLoginCode, signOut, syncNow, useSyncState, verifyLoginCode } from '../sync/manager.ts';
import { ago } from '../lib/prices.ts';

export function AccountSync() {
  const s = useSyncState();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string>();

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMsg(undefined);
    try { await fn(); } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  };

  if (!s.configured) {
    return (
      <section className="card space-y-1 p-4">
        <h2 className="flex items-center gap-2 font-display font-bold"><CloudOff size={18} />Sincronización</h2>
        <p className="text-sm text-stone-500">No está configurada en esta versión de la app. Tus datos se guardan solo en este dispositivo.</p>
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
      <p className="text-sm text-stone-500">Inicia sesión con tu correo para respaldar tus recetas y usarlas en otros dispositivos. No necesitas contraseña: te enviamos un código.</p>
      {step === 'email' ? (
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run(async () => { await sendLoginCode(email.trim()); setStep('code'); }); }}>
          <input className="input" type="email" required autoComplete="email" placeholder="tu@correo.cl" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Correo" />
          <button className="btn-primary" disabled={busy}><Mail size={16} />Enviar</button>
        </form>
      ) : (
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); run(() => verifyLoginCode(email.trim(), code)); }}>
          <p className="text-sm">Te enviamos un correo a <b>{email}</b>. Escribe el código que trae (o toca el link del correo en este mismo dispositivo).</p>
          <div className="flex gap-2">
            <input className="input text-center text-lg tracking-[0.3em]" inputMode="numeric" autoComplete="one-time-code" maxLength={10} placeholder="123456" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} aria-label="Código" />
            <button className="btn-primary" disabled={busy || code.length < 6}>Entrar</button>
          </div>
          <button type="button" className="text-sm text-brand-700 dark:text-brand-400" onClick={() => { setStep('email'); setCode(''); }}>Cambiar correo</button>
        </form>
      )}
      {msg && <p className="text-sm text-rose-600">{msg}</p>}
    </section>
  );
}

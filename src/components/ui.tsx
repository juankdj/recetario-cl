import { useEffect, type ReactNode } from 'react';
import { X, Star, ChevronLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

export function Chip({ active, onClick, children, removable }: { active?: boolean; onClick?: () => void; children: ReactNode; removable?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium ring-1 transition ${
        active
          ? 'bg-brand-700 text-white ring-brand-700'
          : 'bg-white text-stone-700 ring-stone-200 hover:bg-stone-50 dark:bg-stone-900 dark:text-stone-200 dark:ring-stone-700'
      }`}
    >
      {children}
      {removable && <X size={14} />}
    </button>
  );
}

export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative flex max-h-[90dvh] w-full max-w-2xl flex-col rounded-t-3xl bg-cream shadow-xl sm:rounded-3xl dark:bg-stone-900">
        <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3 dark:border-stone-800">
          <h2 className="font-display text-lg font-bold">{title}</h2>
          <button className="btn-ghost !p-2" onClick={onClose} aria-label="Cerrar"><X size={20} /></button>
        </div>
        <div className="overflow-y-auto px-4 py-3">{children}</div>
        {footer && <div className="pb-safe border-t border-stone-200 px-4 pt-3 dark:border-stone-800">{footer}</div>}
      </div>
    </div>
  );
}

export function Stars({ value, onChange, size = 22 }: { value: number; onChange?: (n: number) => void; size?: number }) {
  return (
    <div className="flex gap-0.5" role={onChange ? 'radiogroup' : undefined} aria-label="Calificación">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          disabled={!onChange}
          onClick={() => onChange?.(n === value ? 0 : n)}
          aria-label={`${n} estrellas`}
          className="disabled:cursor-default"
        >
          <Star size={size} className={n <= value ? 'fill-amber-400 text-amber-400' : 'text-stone-300 dark:text-stone-600'} />
        </button>
      ))}
    </div>
  );
}

export function PageHeader({ title, back, right, subtitle }: { title: string; back?: boolean | string; right?: ReactNode; subtitle?: ReactNode }) {
  const nav = useNavigate();
  return (
    <header className="sticky top-0 z-20 flex items-center gap-2 bg-cream/90 px-4 pb-2 pt-[max(env(safe-area-inset-top),0.75rem)] backdrop-blur dark:bg-stone-950/90">
      {back && (
        <button
          className="btn-ghost -ml-2 !p-2"
          onClick={() => (typeof back === 'string' ? nav(back) : window.history.length > 1 ? nav(-1) : nav('/'))}
          aria-label="Volver"
        >
          <ChevronLeft size={24} />
        </button>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="truncate font-display text-xl font-bold">{title}</h1>
        {subtitle && <div className="text-xs text-stone-500">{subtitle}</div>}
      </div>
      {right}
    </header>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-dashed border-stone-300 p-6 text-center text-sm text-stone-500 dark:border-stone-700">{children}</div>;
}

export function Stepper({ value, onChange, min = 1, label }: { value: number; onChange: (n: number) => void; min?: number; label: string }) {
  return (
    <div className="inline-flex items-center rounded-xl bg-white ring-1 ring-stone-200 dark:bg-stone-900 dark:ring-stone-700" aria-label={label}>
      <button className="px-3 py-2 text-lg font-bold" onClick={() => onChange(Math.max(min, value - 1))} aria-label="Menos">−</button>
      <span className="min-w-8 text-center font-semibold tabular-nums">{value}</span>
      <button className="px-3 py-2 text-lg font-bold" onClick={() => onChange(value + 1)} aria-label="Más">+</button>
    </div>
  );
}

import { DIMENSIONS, type TagDimension } from '../domain/tags.ts';
import type { CustomTag } from '../domain/types.ts';
import { Chip, Sheet } from './ui.tsx';

export function FilterSheet({ open, onClose, selected, onToggle, onClear, custom, resultCount }: {
  open: boolean; onClose: () => void; selected: string[]; onToggle: (t: string) => void; onClear: () => void;
  custom: CustomTag[]; resultCount: number;
}) {
  const dims: TagDimension[] = [...DIMENSIONS];
  if (custom.length) dims.push({ id: 'propia', label: 'Mis etiquetas', values: custom.map((c) => ({ id: c.id, label: c.label })) });
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Filtros"
      footer={
        <div className="flex gap-2 pb-2">
          <button className="btn-ghost flex-1" onClick={onClear}>Limpiar</button>
          <button className="btn-primary flex-[2]" onClick={onClose}>Ver {resultCount} {resultCount === 1 ? 'receta' : 'recetas'}</button>
        </div>
      }
    >
      <p className="mb-3 text-xs text-stone-500">Dentro de cada grupo se suma (O); entre grupos se combinan (Y). Ej: Pollo + Invierno + 15–30 min.</p>
      {dims.map((d) => (
        <section key={d.id} className="mb-4">
          <h3 className="label">{d.label}{d.id === 'presupuesto' && ' (por porción)'}</h3>
          <div className="flex flex-wrap gap-2">
            {d.values.map((v) => {
              const id = `${d.id}:${v.id}`;
              return (
                <Chip key={id} active={selected.includes(id)} onClick={() => onToggle(id)}>
                  {v.emoji && <span>{v.emoji}</span>}{v.label}
                </Chip>
              );
            })}
          </div>
        </section>
      ))}
    </Sheet>
  );
}

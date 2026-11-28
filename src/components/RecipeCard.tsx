import { Link } from 'react-router-dom';
import { Clock, Heart } from 'lucide-react';
import type { Recipe } from '../domain/types.ts';
import { RecipeImage } from './RecipeImage.tsx';
import { clp } from '../domain/units.ts';
import { tagLabel } from '../domain/tags.ts';

const DIFF = { facil: 'Fácil', media: 'Media', dificil: 'Difícil' };

export function RecipeCard({ recipe, favorite, perServing, compact }: { recipe: Recipe; favorite?: boolean; perServing?: number; compact?: boolean }) {
  const total = recipe.prepMin + recipe.cookMin;
  const protein = recipe.tags.find((t) => t.startsWith('proteina:'));
  return (
    <Link to={`/receta/${recipe.id}`} className={`card group block overflow-hidden ${compact ? 'w-44 shrink-0' : ''}`}>
      <div className="relative">
        <RecipeImage recipe={recipe} className={`w-full ${compact ? 'h-28' : 'h-36'} transition group-hover:scale-[1.02]`} />
        {favorite && (
          <span className="absolute right-2 top-2 rounded-full bg-white/90 p-1.5 dark:bg-stone-900/90">
            <Heart size={14} className="fill-rose-500 text-rose-500" />
          </span>
        )}
      </div>
      <div className="p-3">
        <h3 className="line-clamp-2 font-display font-bold leading-tight">{recipe.name}</h3>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-500 dark:text-stone-400">
          <span className="inline-flex items-center gap-1"><Clock size={12} />{fmtMin(total)}</span>
          <span>{DIFF[recipe.difficulty]}</span>
          {perServing != null && perServing > 0 && <span className="font-medium text-stone-700 dark:text-stone-300">{clp(perServing)}/porción</span>}
        </div>
        {!compact && protein && <div className="mt-1 text-xs text-brand-700 dark:text-brand-400">{tagLabel(protein)}</div>}
      </div>
    </Link>
  );
}

export function fmtMin(m: number) {
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

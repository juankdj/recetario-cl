import type { Recipe } from '../domain/types.ts';

const GRADIENTS: [string, string][] = [
  ['tipo:postre', 'from-pink-200 to-rose-300 dark:from-pink-900 dark:to-rose-950'],
  ['tipo:bebida', 'from-amber-100 to-orange-300 dark:from-amber-900 dark:to-orange-950'],
  ['tipo:sopa', 'from-amber-200 to-orange-400 dark:from-amber-800 dark:to-orange-950'],
  ['tipo:ensalada', 'from-lime-200 to-emerald-300 dark:from-lime-900 dark:to-emerald-950'],
  ['tipo:acompanamiento', 'from-lime-100 to-green-300 dark:from-lime-900 dark:to-green-950'],
  ['proteina:pescado', 'from-sky-200 to-cyan-300 dark:from-sky-900 dark:to-cyan-950'],
  ['proteina:mariscos', 'from-sky-200 to-teal-300 dark:from-sky-900 dark:to-teal-950'],
  ['proteina:legumbres', 'from-yellow-100 to-amber-300 dark:from-yellow-900 dark:to-amber-950'],
];

export function RecipeImage({ recipe, className = '', big }: { recipe: Recipe; className?: string; big?: boolean }) {
  if (recipe.image) {
    return <img src={recipe.image} alt={recipe.name} loading="lazy" className={`object-cover ${className}`} />;
  }
  const g = GRADIENTS.find(([t]) => recipe.tags.includes(t))?.[1] ?? 'from-orange-200 to-red-300 dark:from-orange-900 dark:to-red-950';
  return (
    <div className={`flex items-center justify-center bg-gradient-to-br ${g} ${className}`} role="img" aria-label={recipe.name}>
      <span className={big ? 'text-8xl drop-shadow' : 'text-5xl drop-shadow-sm'}>{recipe.emoji ?? '🍽️'}</span>
    </div>
  );
}

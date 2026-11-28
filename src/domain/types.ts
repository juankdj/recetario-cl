import type { Product, StoreId } from '../../shared/supermarkets/types.ts';
import type { TagId } from './tags.ts';

export type { Product, StoreId };

export type Unit =
  | 'g' | 'kg' | 'ml' | 'l' | 'un'
  | 'cda' | 'cdta' | 'taza'
  | 'diente' | 'pizca' | 'al_gusto' | 'atado' | 'rama' | 'lata' | 'sobre' | 'hoja' | 'trozo';

export type Difficulty = 'facil' | 'media' | 'dificil';

export interface RecipeIngredient {
  key?: string;
  name: string;
  qty?: number;
  unit: Unit;
  note?: string;
  group?: string;
}

export interface Step {
  text: string;
  timerMin?: number;
}

export interface Recipe {
  id: string;
  name: string;
  description?: string;
  image?: string;
  emoji?: string;
  servings: number;
  prepMin: number;
  cookMin: number;
  difficulty: Difficulty;
  tags: TagId[];
  ingredients: RecipeIngredient[];
  steps: Step[];
  source?: string;
  isSeed?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface UserRecipe {
  recipeId: string;
  favorite: boolean;
  rating: number;
  notes: string;
  cooked: { date: number; servings: number }[];
}

export interface CustomTag {
  id: string;
  label: string;
}

export interface PantryItem {
  key: string;
  label: string;
}

export interface PriceCacheEntry {
  id: string; // `${store}|${term}`
  store: StoreId;
  term: string;
  products: Product[];
  fetchedAt: number;
  error?: string;
  fallbackUrl: string;
}

export interface PreferredProduct {
  id: string; // `${ingredientKey}|${store}`
  ingredientKey: string;
  store: StoreId;
  product: Product;
  savedAt: number;
}

export interface ShoppingList {
  id: string;
  name: string;
  createdAt: number;
  recipes: { recipeId: string; servings: number }[];
  extras: { name: string; qty?: number; unit: Unit }[];
  checked: Record<string, boolean>;
  storeMode: 'cheapest' | StoreId;
}

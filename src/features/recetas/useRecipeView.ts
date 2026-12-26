import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { db } from '../../db';
import { soupPrefsOf } from '../../db/repo';
import { isValidGrams, NO_SELECTION } from '../../domain/recipes/modular';
import { resolveRecipe, SERVING_CHOICES, type ResolvedRecipe, type SoupPrefs } from '../../domain/recipes/resolve';
import { SLOTS, type ModularSelection, type Recipe } from '../../domain/recipes/types';
import { catalog, recipeById } from '../../seed';

const NO_SOUP: SoupPrefs = { brothType: 'vegetable_concentrate', includeOptional: false };

// A soup on its own defaults to its base batch of 3; everything else to one plate.
export function parseServings(value: string | null, method?: string | null): number {
  return SERVING_CHOICES.find((s) => String(s) === value) ?? (method === 'soup' ? 3 : 1);
}

// The modular choice lives in the URL like the rest of the options: one parameter per changed slot and
// "g" with the custom grams ("chicken_breast:180,potato:300").
function writeSelection(params: URLSearchParams, { slots, grams }: ModularSelection): void {
  for (const slot of SLOTS) {
    const id = slots[slot];
    if (id) params.set(slot, id);
    else params.delete(slot);
  }
  const custom = Object.entries(grams).map(([id, value]) => `${id}:${String(value)}`);
  if (custom.length > 0) params.set('g', custom.join(','));
  else params.delete('g');
}

function readSelection(params: URLSearchParams): ModularSelection {
  const selection: ModularSelection = { slots: {}, grams: {} };
  for (const slot of SLOTS) {
    const id = params.get(slot);
    if (id) selection.slots[slot] = id;
  }
  for (const pair of params.get('g')?.split(',') ?? []) {
    const [id, value] = pair.split(':');
    const grams = Number(value);
    if (id && isValidGrams(grams)) selection.grams[id] = grams;
  }
  return selection;
}

export function recipeSearch(
  servings: number,
  proteinId: string | null | undefined,
  method?: string | null,
  selection: ModularSelection = NO_SELECTION,
): string {
  const params = new URLSearchParams({ p: String(servings) });
  if (proteinId) params.set('prot', proteinId);
  if (method) params.set('m', method);
  writeSelection(params, selection);
  return `?${params.toString()}`;
}

export type RecipeView = {
  recipe: Recipe | undefined;
  prefs: SoupPrefs | undefined;
  resolved: ResolvedRecipe | undefined;
  selection: ModularSelection;
  // Link parameters that reproduce this exact view.
  search: string;
  setServings: (servings: number) => void;
  setProtein: (proteinId: string) => void;
  setMethod: (method: string) => void;
  setSelection: (selection: ModularSelection) => void;
};

export function useRecipeView(recipeId: string): RecipeView {
  const [params, setParams] = useSearchParams();
  const recipe = recipeById.get(recipeId);
  const method = params.get('m');
  const servings = parseServings(params.get('p'), method);
  const proteinId = params.get('prot') ?? undefined;
  const selection = useMemo(() => readSelection(params), [params]);

  const prefs = useLiveQuery(async () => {
    if (recipe?.kind !== 'soupMeal') return NO_SOUP;
    return soupPrefsOf(recipe.soup, await db.soupPrefs.get(recipe.soup.id));
  }, [recipe]);

  const resolved = useMemo(() => {
    if (!recipe || !prefs) return undefined;
    const options = { ...prefs, servings, method, selection, ...(proteinId === undefined ? {} : { proteinId }) };
    return resolveRecipe(recipe, options, catalog);
  }, [recipe, prefs, servings, proteinId, method, selection]);

  const update = (change: (current: URLSearchParams) => void) =>
    setParams(
      (current) => {
        change(current);
        return current;
      },
      { replace: true },
    );
  const setParam = (key: string, value: string) => update((current) => current.set(key, value));

  return {
    recipe,
    prefs,
    resolved,
    selection,
    search: recipeSearch(servings, resolved?.protein?.id, resolved?.method, selection),
    setServings: (next) => setParam('p', String(next)),
    setProtein: (next) => setParam('prot', next),
    setMethod: (next) => setParam('m', next),
    setSelection: (next) => update((current) => writeSelection(current, next)),
  };
}

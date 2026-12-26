import type { z } from 'zod';
import rawFixes from '../../data/step-fixes.json';
import rawVariants from '../../data/ichef-variants.json';
// Named imports let the bundler drop the top-level sections of the JSON the app never reads.
import {
  breakfastPresets,
  components,
  dailySupplements,
  foodSafety,
  ingredientCatalog as modularIngredients,
  mainPresets,
  methods,
  schemaVersion as modularVersion,
  sharedMainIngredients,
  snackPresets,
} from '../../data/modular-catalog.json';
import { categories, ingredientCatalog, schemaVersion } from '../../data/recetario.json';
import { rawModularSchema } from '../domain/recipes/modular.schema';
import { applyStepFixes, normalizeRecetario } from '../domain/recipes/normalize';
import { mergeCatalog, normalizeModular } from '../domain/recipes/normalizeModular';
import { rawRecetarioSchema, rawStepFixesSchema, rawVariantsSchema } from '../domain/recipes/raw.schema';
import type { Recipe, Soup } from '../domain/recipes/types';

function parseWith<S extends z.ZodType>(name: string, schema: S, value: unknown): z.infer<S> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  throw new Error(`${name} is invalid at "${issue?.path.map(String).join('.') ?? ''}": ${issue?.message ?? 'unknown'}`);
}

function parse() {
  const book = applyStepFixes(
    parseWith('recetario.json', rawRecetarioSchema, { schemaVersion, ingredientCatalog, categories }),
    parseWith('step-fixes.json', rawStepFixesSchema, rawFixes),
  );
  const base = normalizeRecetario(book, parseWith('ichef-variants.json', rawVariantsSchema, rawVariants));
  const overlay = parseWith('modular-catalog.json', rawModularSchema, {
    schemaVersion: modularVersion,
    ingredientCatalog: modularIngredients,
    methods,
    sharedMainIngredients,
    components,
    mainPresets,
    breakfastPresets,
    snackPresets,
    dailySupplements,
    foodSafety,
  });
  const catalog = mergeCatalog(base.catalog, overlay);
  const modular = normalizeModular(overlay, catalog);
  const recipes: Recipe[] = [...modular.recipes, ...base.recipes];
  if (new Set(recipes.map((r) => r.id)).size !== recipes.length) throw new Error('modular-catalog.json repeats a recipe id of the book');
  return { catalog, recipes, supplement: modular.supplement };
}

const { catalog, recipes, supplement } = parse();

export { catalog, recipes, supplement };

export const activeRecipeCount = recipes.filter((r) => !r.archived).length;

export const recipeById: ReadonlyMap<string, Recipe> = new Map(recipes.map((r) => [r.id, r]));

export const soupById: ReadonlyMap<string, Soup> = new Map(
  recipes.flatMap((r) => (r.kind === 'soupMeal' ? [[r.soup.id, r.soup] as const] : [])),
);

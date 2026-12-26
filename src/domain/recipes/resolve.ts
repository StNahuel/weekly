import { calculateNutrition, type NutritionEstimate } from '../nutrition';
import { roundGrams, roundTenth } from '../roundGrams';
import { modularLines, modularMinutes, modularSteps, modularTitle, NO_SELECTION } from './modular';
import { summarizeDevices } from './normalize';
import {
  MODULAR_METHODS,
  type Addition,
  type BrothType,
  type Catalog,
  type Device,
  type ModularMethodId,
  type ModularSelection,
  type PlateMethodId,
  type ProteinOption,
  type Recipe,
  type Soup,
  type SoupMeal,
  type Step,
} from './types';

export const SERVING_CHOICES = [1, 2, 3, 4] as const;
export const CAPACITY_WARNING_GRAMS = 1650;
export const WATER_ID = 'water';

export type SoupPrefs = { brothType: BrothType; includeOptional: boolean };

export type RecipeOptions = SoupPrefs & {
  servings: number;
  proteinId?: string;
  method?: string | null;
  selection?: ModularSelection;
};

export type ResolvedLine = { ingredientId: string; name: string; grams: number };

export type ResolvedStep = Step & { usesBoneBroth: boolean };

export type SectionKind = 'main' | 'soup' | 'protein';

export type Section = { kind: SectionKind; title: string; steps: ResolvedStep[] };

export type ResolvedRecipe = {
  recipe: Recipe;
  method: MethodId;
  title: string;
  summary: string | null;
  minutes: number | null;
  servings: number;
  protein: ProteinOption | null;
  devices: Device[];
  sections: Section[];
  totals: ResolvedLine[];
  soupLines: ResolvedLine[];
  otherLines: ResolvedLine[];
  nutritionPerPortion: NutritionEstimate;
  soupTotalGrams: number | null;
  capacityWarning: boolean;
};

const scale = (additions: readonly Addition[], factor: number): Addition[] =>
  additions.map((a) => (a.fixed ? a : { ...a, grams: roundGrams(a.grams * factor) })).filter((a) => a.grams > 0);

export function sumLines(additions: readonly ResolvedLine[]): ResolvedLine[] {
  const totals = new Map<string, ResolvedLine>();
  for (const a of additions) {
    const previous = totals.get(a.ingredientId);
    totals.set(a.ingredientId, {
      ingredientId: a.ingredientId,
      name: previous?.name ?? a.name,
      grams: roundTenth((previous?.grams ?? 0) + a.grams),
    });
  }
  return [...totals.values()];
}

const linesOf = (sections: readonly Section[]) =>
  sumLines(sections.flatMap((s) => s.steps.flatMap((step) => step.additions)));

export function soupSteps(soup: Soup, servings: number, prefs: SoupPrefs): ResolvedStep[] {
  if (!soup.scaleServings.includes(servings)) {
    throw new Error(`${soup.id} supports ${soup.scaleServings.join(', ')} servings, got ${servings}`);
  }
  const factor = servings / soup.baseServings;
  return soup.steps.flatMap((step): ResolvedStep[] => {
    const alt = prefs.brothType === 'bone_ready' ? step.boneAlternative : undefined;
    const base = alt ? [...step.additions.filter((a) => !alt.replaces.includes(a.ingredientId)), ...alt.additions] : step.additions;
    const kept = prefs.includeOptional ? base : base.filter((a) => !a.optional);
    // A step that only adds an optional ingredient disappears when it is not chosen.
    if (base.length > 0 && kept.length === 0) return [];
    return [{ ...step, additions: scale(kept, factor), usesBoneBroth: alt !== undefined }];
  });
}

export function proteinOf(recipe: SoupMeal, proteinId: string | undefined): ProteinOption {
  const fallback = recipe.proteins.find((p) => p.id === recipe.defaultProteinId) ?? recipe.proteins[0];
  const protein = recipe.proteins.find((p) => p.id === proteinId) ?? fallback;
  if (!protein) throw new Error(`${recipe.id} has no protein options`);
  return protein;
}

export type MethodId = PlateMethodId | ModularMethodId | 'meal' | 'soup';

export type MethodChoice = { id: MethodId; label: string };

const modularMethod = (method: MethodId): ModularMethodId | null => MODULAR_METHODS.find((m) => m === method) ?? null;

// Plates offer "Con iChef" (when a variant exists) and the original; soup meals can be cooked as soup only.
export function methodChoices(recipe: Recipe): MethodChoice[] {
  if (recipe.kind === 'soupMeal') {
    return [
      { id: 'meal', label: 'Sopa + proteína' },
      { id: 'soup', label: 'Solo la sopa' },
    ];
  }
  if (recipe.kind === 'modular') return recipe.methods;
  return recipe.methods.map((m) => ({ id: m.id, label: m.id === 'ichef' ? 'Con iChef' : 'Original' }));
}

export function methodOf(recipe: Recipe, requested: string | null | undefined): MethodId {
  const choices = methodChoices(recipe);
  return (choices.find((c) => c.id === requested) ?? choices[0] ?? { id: 'original' }).id;
}

export function displayTitle(recipe: Recipe, protein: ProteinOption | null, method?: MethodId): string {
  if (recipe.kind !== 'soupMeal') return recipe.title;
  if (method === 'soup') return `Sopa ${recipe.soup.title}`;
  return protein ? `${recipe.soup.title} + ${protein.title}` : recipe.title;
}

export function minutesOf(recipe: Recipe, method?: MethodId): number | null {
  if (recipe.kind === 'modular') return recipe.minutes;
  if (recipe.kind === 'soupMeal') return method === 'soup' ? recipe.soup.minutes : recipe.minutesMakingSoup;
  const chosen = recipe.methods.find((m) => m.id === methodOf(recipe, method));
  return chosen?.minutes ?? recipe.minutes;
}

export function hasOptionalSoupIngredient(recipe: Recipe): boolean {
  return recipe.kind === 'soupMeal' && recipe.soup.steps.some((s) => s.additions.some((a) => a.optional));
}

const scaledSteps = (steps: readonly Step[], factor: number): ResolvedStep[] =>
  steps.map((step) => ({ ...step, additions: scale(step.additions, factor), usesBoneBroth: false }));

export function resolveRecipe(recipe: Recipe, options: RecipeOptions, catalog: Catalog): ResolvedRecipe {
  const { servings } = options;
  const method = methodOf(recipe, options.method);
  let sections: Section[];
  let protein: ProteinOption | null = null;
  let summary: string | null = null;
  let soupLines: ResolvedLine[] = [];
  let otherLines: ResolvedLine[] = [];
  let title: string | null = null;
  let minutes = minutesOf(recipe, method);

  if (recipe.kind === 'modular') {
    const selection = options.selection ?? NO_SELECTION;
    const cookWith = recipe.methods.length > 0 ? modularMethod(method) : null;
    title = modularTitle(recipe, selection);
    minutes = modularMinutes(recipe, selection, cookWith);
    sections = [{ kind: 'main', title: 'Preparación', steps: modularSteps(recipe, selection, cookWith, servings) }];
    otherLines = modularLines(recipe, selection, servings);
  } else if (recipe.kind === 'plate') {
    const chosen = recipe.methods.find((m) => m.id === method) ?? recipe.methods[0];
    summary = chosen?.summary ?? null;
    sections = [{ kind: 'main', title: 'Preparación', steps: scaledSteps(chosen?.steps ?? recipe.steps, servings / recipe.baseServings) }];
    otherLines = linesOf(sections);
  } else {
    const soupSection: Section = { kind: 'soup', title: `Sopa ${recipe.soup.title}`, steps: soupSteps(recipe.soup, servings, options) };
    sections = [soupSection];
    soupLines = linesOf([soupSection]);
    if (method === 'meal') {
      protein = proteinOf(recipe, options.proteinId);
      const proteinSection: Section = {
        kind: 'protein',
        title: protein.title,
        steps: scaledSteps(protein.steps, servings / recipe.baseServings),
      };
      sections.push(proteinSection);
      otherLines = linesOf([proteinSection]);
    }
  }

  const totals = sumLines([...otherLines, ...soupLines]);
  const soupTotalGrams = recipe.kind === 'soupMeal' ? roundTenth(soupLines.reduce((s, l) => s + l.grams, 0)) : null;
  return {
    recipe,
    method,
    title: title ?? displayTitle(recipe, protein, method),
    summary,
    minutes,
    servings,
    protein,
    devices: summarizeDevices(sections.flatMap((s) => s.steps)),
    sections,
    totals,
    soupLines,
    otherLines,
    nutritionPerPortion: calculateNutrition(
      totals.map((l) => ({ ingredientId: l.ingredientId, grams: l.grams / servings })),
      catalog,
    ),
    soupTotalGrams,
    capacityWarning: soupTotalGrams !== null && soupTotalGrams >= CAPACITY_WARNING_GRAMS,
  };
}

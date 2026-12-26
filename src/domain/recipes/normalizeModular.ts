import { calculateNutrition } from '../nutrition';
import { modularLines, modularMinutes, modularSteps, NO_SELECTION } from './modular';
import type { RawComponent, RawModular } from './modular.schema';
import { catalogItemOf, searchable, summarizeDevices } from './normalize';
import {
  MODULAR_METHODS,
  type Catalog,
  type CatalogItem,
  type Category,
  type ComponentMethod,
  type ComponentStep,
  type Line,
  type Modular,
  type Slot,
  type SlotId,
  type SlotOption,
  type Supplement,
} from './types';

type RawLine = RawModular['sharedMainIngredients'][number];
type RawMethod = RawComponent['methods']['ichef'];

// Adds the overlay's new ingredients and fills in missing weight bases. Everything already in the book
// (name, shop section, macros) wins, so the overlay can never overwrite a value taken from a label.
export function mergeCatalog(base: Catalog, raw: RawModular): Catalog {
  const catalog = new Map(base);
  for (const rawItem of raw.ingredientCatalog) {
    const existing = catalog.get(rawItem.id);
    const incoming = catalogItemOf(rawItem);
    if (!existing) {
      catalog.set(rawItem.id, incoming);
      continue;
    }
    if (existing.weightBasis && incoming.weightBasis && existing.weightBasis !== incoming.weightBasis) {
      throw new Error(`Weight basis of "${rawItem.id}" is ${existing.weightBasis} in the book and ${incoming.weightBasis} in the modular catalog`);
    }
    if (!existing.weightBasis && incoming.weightBasis) {
      const merged: CatalogItem = { ...existing, weightBasis: incoming.weightBasis };
      catalog.set(rawItem.id, merged);
    }
  }
  return catalog;
}

type Doneness = {
  internalTemperatureC?: number | undefined;
  restMinutes?: number | undefined;
  groundMeatTemperatureC?: number | undefined;
  doneness?: string | undefined;
};

export function verifyText(safety: Doneness | undefined): string | undefined {
  if (!safety) return undefined;
  if (safety.internalTemperatureC === undefined) return safety.doneness;
  const rest = safety.restMinutes ? ` y ${String(safety.restMinutes)} minutos de reposo` : '';
  const ground = safety.groundMeatTemperatureC ? ` Carne picada: ${String(safety.groundMeatTemperatureC)} °C.` : '';
  return `${String(safety.internalTemperatureC)} °C en el centro${rest}.${ground}`;
}

function methodOf(raw: RawMethod, where: string): ComponentMethod {
  if (raw.status === 'hybrid' ? !raw.fallbackMethod : !raw.steps) throw new Error(`${where}: "${raw.status}" method is incomplete`);
  const method: ComponentMethod = {
    status: raw.status,
    steps: (raw.steps ?? []).map((s): ComponentStep => {
      const step: ComponentStep = { instruction: s.instruction, appliance: s.appliance ?? 'none' };
      if (s.minutesRange) step.minutesRange = s.minutesRange;
      if (s.temperatureC !== undefined) step.temperatureC = s.temperatureC;
      if (s.mode) step.mode = s.mode;
      return step;
    }),
  };
  if (raw.fallbackMethod) method.fallback = raw.fallbackMethod;
  if (raw.reason) method.reason = raw.reason;
  return method;
}

export function lineReader(catalog: Catalog) {
  return (l: RawLine, where: string): Line => {
    const item = catalog.get(l.ingredientId);
    if (!item) throw new Error(`Unknown ingredient "${l.ingredientId}" in ${where}`);
    if (l.weightBasis && l.weightBasis !== item.weightBasis) {
      throw new Error(`${where}: ${l.ingredientId} is weighed "${l.weightBasis}" but the catalog says "${item.weightBasis ?? 'unknown'}"`);
    }
    return { ingredientId: l.ingredientId, name: item.name, grams: l.grams };
  };
}

export type ModularDraft = Omit<Modular, 'kind' | 'baseServings' | 'devices' | 'referenceKcal' | 'searchText'>;

// Fills in what follows from the recipe's own default choices.
export function finishModular(draft: ModularDraft, catalog: Catalog): Modular {
  const recipe: Modular = {
    ...draft,
    kind: 'modular',
    baseServings: 1,
    devices: [],
    referenceKcal: 0,
    searchText: searchable(
      draft.title,
      ...draft.base.map((l) => l.name),
      ...draft.slots.flatMap((s) => s.options.filter((o) => o.id === s.defaultId)).flatMap((o) => [o.label, ...o.lines.map((l) => l.name)]),
    ),
  };
  const method = recipe.methods[0]?.id ?? null;
  return {
    ...recipe,
    devices: summarizeDevices(modularSteps(recipe, NO_SELECTION, method, 1)),
    minutes: modularMinutes(recipe, NO_SELECTION, method),
    referenceKcal: calculateNutrition(modularLines(recipe, NO_SELECTION, 1), catalog).kcal,
  };
}

export function normalizeModular(raw: RawModular, catalog: Catalog): { recipes: Modular[]; supplement: Supplement; safetyNotes: string[] } {
  const line = lineReader(catalog);

  const component = (c: RawComponent): SlotOption => {
    const option: SlotOption = {
      id: c.id,
      label: c.label,
      lines: c.ingredients.map((l) => line(l, c.id)),
      methods: {
        air_fryer: methodOf(c.methods.air_fryer, `${c.id} air_fryer`),
        skillet: methodOf(c.methods.skillet, `${c.id} skillet`),
        ichef: methodOf(c.methods.ichef, `${c.id} ichef`),
      },
    };
    const verify = verifyText(c.safety);
    if (verify) option.verify = verify;
    return option;
  };

  const { components } = raw;
  const optionsBySlot: Readonly<Record<SlotId, SlotOption[]>> = {
    protein: components.proteins.map(component),
    carb: components.carbs.map(component),
    vegetables: components.vegetableMixes.map(component),
    seasoning: components.seasoningProfiles.map((s) => ({
      id: s.id,
      label: s.label,
      lines: s.ingredients.map((l) => line(l, s.id)),
      instruction: s.instruction,
    })),
    fruit: components.fruitOptions.map((f) => ({ id: f.id, label: f.label, lines: f.ingredients.map((l) => line(l, f.id)) })),
  };

  const slot = (id: SlotId, label: string, defaultId: string, where: string, allowedIds?: readonly string[]): Slot => {
    const options = allowedIds ? optionsBySlot[id].filter((o) => allowedIds.includes(o.id)) : optionsBySlot[id];
    if (!options.some((o) => o.id === defaultId)) throw new Error(`${where}: unknown ${id} "${defaultId}"`);
    return { id, label, defaultId, options };
  };

  const finish = (draft: ModularDraft) => finishModular(draft, catalog);

  const methods = MODULAR_METHODS.map((id) => ({ id, label: raw.methods.find((m) => m.id === id)?.label ?? id }));
  const notes = raw.foodSafety.general.filter((note) => !note.startsWith('No inventes'));
  const mains = raw.mainPresets.map((p) =>
    finish({
      id: p.id,
      title: p.label,
      category: 'principales',
      // Replaced by the fixed menu; kept for the plates already saved in a shopping list.
      archived: true,
      isDefault: false,
      slots: [
        slot('protein', 'Proteína', p.slots.protein, p.id),
        slot('carb', 'Guarnición', p.slots.carb, p.id),
        slot('vegetables', 'Vegetales', p.slots.vegetables, p.id),
        slot('seasoning', 'Condimento', p.slots.seasoning, p.id),
      ],
      base: raw.sharedMainIngredients.map((l) => line(l, p.id)),
      methods,
      instruction: null,
      minutes: null,
      notes,
    }),
  );

  const simple = (category: Category) => (p: RawModular['breakfastPresets'][number]) =>
    finish({
      id: p.id,
      title: p.label,
      category,
      archived: false,
      isDefault: p.default === true,
      slots: p.fruitSlot ? [slot('fruit', 'Fruta', p.fruitSlot.defaultId, p.id, p.fruitSlot.allowedIds)] : [],
      base: p.ingredients.map((l) => line(l, p.id)),
      methods: [],
      instruction: p.instruction,
      minutes: p.minutes ?? null,
      notes: [],
    });

  const fruitOnly = finish({
    id: 'snack_fruit',
    title: 'Fruta',
    category: 'meriendas',
    archived: false,
    isDefault: false,
    slots: [slot('fruit', 'Fruta', components.fruitOptions[0]?.id ?? '', 'snack_fruit')],
    base: [],
    methods: [],
    instruction: 'Lavá o pelá la fruta y comela entera, sola o después de una comida.',
    minutes: null,
    notes: [],
  });

  const [rawSupplement] = raw.dailySupplements;
  const [dose] = rawSupplement?.ingredients ?? [];
  if (!rawSupplement || !dose) throw new Error('The modular catalog has no daily supplement');
  return {
    recipes: [...raw.breakfastPresets.map(simple('desayunos')), ...mains, ...raw.snackPresets.map(simple('meriendas')), fruitOnly],
    safetyNotes: notes,
    supplement: {
      ingredientId: line(dose, rawSupplement.id).ingredientId,
      label: rawSupplement.label,
      gramsPerDay: dose.grams,
      doseRangeG: rawSupplement.doseRangeG,
    },
  };
}

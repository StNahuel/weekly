import type { ResolvedStep } from './resolve';
import {
  SLOTS,
  type Addition,
  type Appliance,
  type ComponentMethod,
  type ComponentStep,
  type Device,
  type Line,
  type MachineSettings,
  type Modular,
  type ModularMethodId,
  type ModularSelection,
  type SlotId,
  type SlotOption,
} from './types';

export const NO_SELECTION: ModularSelection = { slots: {}, grams: {} };

export const MIN_GRAMS = 1;
export const MAX_GRAMS = 1000;

export const isValidGrams = (grams: number) => Number.isFinite(grams) && grams >= MIN_GRAMS && grams <= MAX_GRAMS;

// Unknown option ids (an older selection, a hand-edited link) fall back to the preset's own.
export function optionOf(recipe: Modular, selection: ModularSelection, slotId: SlotId): SlotOption | undefined {
  const slot = recipe.slots.find((s) => s.id === slotId);
  return slot?.options.find((o) => o.id === selection.slots[slotId]) ?? slot?.options.find((o) => o.id === slot.defaultId);
}

const scaled = (lines: readonly Line[], selection: ModularSelection, servings: number): Line[] =>
  lines.map((l) => ({ ...l, grams: (selection.grams[l.ingredientId] ?? l.grams) * servings }));

// The one ingredient list behind the detail, the steps, nutrition and shopping.
export function modularLines(recipe: Modular, selection: ModularSelection, servings: number): Line[] {
  const chosen = SLOTS.flatMap((id) => optionOf(recipe, selection, id)?.lines ?? []);
  return scaled(recipe.methods.length > 0 ? [...chosen, ...recipe.base] : [...recipe.base, ...chosen], selection, servings);
}

const isDefaultSelection = (recipe: Modular, selection: ModularSelection) =>
  recipe.slots.every((s) => optionOf(recipe, selection, s.id)?.id === s.defaultId);

export function modularTitle(recipe: Modular, selection: ModularSelection): string {
  const label = (id: SlotId) => optionOf(recipe, selection, id)?.label ?? '';
  const lower = (id: SlotId) => label(id).toLocaleLowerCase('es');
  if (recipe.methods.length === 0) {
    return recipe.base.length === 0 ? label('fruit') : recipe.title.replace(/fruta$/, () => lower('fruit'));
  }
  if (isDefaultSelection(recipe, selection)) return recipe.title;
  return `${label('protein')} con ${lower('carb')}, ${lower('vegetables')}`;
}

export function selectOption(recipe: Modular, selection: ModularSelection, slotId: SlotId, optionId: string): ModularSelection {
  const next: ModularSelection = { slots: { ...selection.slots, [slotId]: optionId }, grams: {} };
  // Custom grams stay for the ingredients still on the plate and go away with the replaced component.
  const kept = new Set(modularLines(recipe, next, 1).map((l) => l.ingredientId));
  next.grams = Object.fromEntries(Object.entries(selection.grams).filter(([id]) => kept.has(id)));
  return next;
}

// Ingredients that go in while cooking; the rest of the seasoning finishes the plate.
const COOKED_SEASONING = new Set(['garlic', 'ginger', 'black_pepper']);

const DEVICE_BY_APPLIANCE: Readonly<Record<Appliance, Device>> = {
  air_fryer: 'air_fryer',
  skillet: 'hornalla',
  stovetop: 'hornalla',
  ichef: 'ichef',
  none: 'sin_coccion',
};

const STEAM_WATER_GRAMS = 750;
const LID = 'Tapa sin taza medidora';

// Programs and fixed water follow docs/ICHEF_REFERENCE.md (portal ids 190, 1193, 1178), as the "Con iChef"
// recipes already do. They are not tested on the user's device, so every step that uses them says so.
const STEAM_MACHINE: Omit<MachineSettings, 'durationSecondsRange'> = {
  temperatureCRange: null,
  speed: { mode: 'numeric', value: 1 },
  reverseIfSupported: false,
  steam: true,
  accessories: ['Vaporera', LID],
};

type GrainMode = { waterGrams: number; basket: boolean; extra: string; machine: Omit<MachineSettings, 'durationSecondsRange'> };

const GRAIN_MODES: Readonly<Record<string, GrainMode>> = {
  rice_dry: {
    waterGrams: 1000,
    basket: true,
    extra: 'El arroz va dentro de la canasta de cocción; el agua es la misma para 1–4 porciones.',
    machine: {
      temperatureCRange: [100, 100],
      speed: { mode: 'numeric', value: 2 },
      reverseIfSupported: false,
      accessories: ['Canasta de cocción dentro del vaso', LID, 'Bandeja de la vaporera arriba (antisalpicaduras)'],
    },
  },
  wholewheat_pasta_dry: {
    waterGrams: 1500,
    basket: false,
    extra: 'Calentá primero el agua a 100 °C (vel. 1, unos 8 minutos) y recién ahí sumá la pasta. Escurrila con la canasta.',
    machine: {
      temperatureCRange: [95, 95],
      speed: { mode: 'numeric', value: 0.3 },
      reverseIfSupported: true,
      accessories: [LID, 'Canasta de cocción arriba de la tapa (antisalpicaduras)'],
    },
  },
};

const MODEL_CHECK =
  'Sin probar en tu iChef: confirmá en el manual el programa, los accesorios y el llenado máximo. Si tu modelo no lo tiene, elegí Sartén / hornalla.';

type Chosen = { method: ComponentMethod; reason: string | null };

export function componentMethod(option: SlotOption, preferred: ModularMethodId): Chosen {
  const seen = new Set<ModularMethodId>();
  let id = preferred;
  let reason: string | null = null;
  for (;;) {
    const method = option.methods?.[id];
    if (!method || seen.has(id)) throw new Error(`${option.id}: no usable method for ${preferred}`);
    if (method.status !== 'hybrid') return { method, reason };
    seen.add(id);
    reason ??= method.reason ?? null;
    if (!method.fallback) throw new Error(`${option.id}: hybrid ${id} has no fallback`);
    id = method.fallback;
  }
}

type Part = Chosen & { slotId: SlotId; option: SlotOption; appliance: Appliance | null };

const COOKING_ORDER = ['carb', 'protein', 'vegetables'] as const;

function partsOf(recipe: Modular, selection: ModularSelection, preferred: ModularMethodId): Part[] {
  const parts = COOKING_ORDER.flatMap((slotId): Part[] => {
    const option = optionOf(recipe, selection, slotId);
    if (!option) return [];
    const chosen = componentMethod(option, preferred);
    return [{ ...chosen, slotId, option, appliance: chosen.method.steps.find((s) => s.minutesRange)?.appliance ?? null }];
  });
  // Cooked parts first (the slow side starts); cold parts are put together at the end.
  return [...parts.filter((p) => p.appliance !== null), ...parts.filter((p) => p.appliance === null)];
}

// Splits the plate's single oil allowance in steps of half a gram; the parts always add up to the total.
export function splitGrams(total: number, count: number): number[] {
  const upTo = (i: number) => (i === count ? total : Math.round((total * i * 2) / count) / 2);
  return Array.from({ length: count }, (_, i) => upTo(i + 1) - upTo(i));
}

const toAddition = (line: Line, place?: Addition['place']): Addition => ({ ...line, optional: false, ...(place ? { place } : {}) });

const water = (grams: number): Addition => ({ ingredientId: 'water', name: 'Agua', grams, optional: false, fixed: true });

function titleOf(option: SlotOption, step: ComponentStep, cooked: boolean): string {
  switch (step.appliance) {
    case 'air_fryer':
      return `${option.label} en air fryer`;
    case 'skillet':
      return `${option.label} en sartén`;
    case 'stovetop':
      return `${option.label} en olla`;
    case 'ichef':
      return step.mode === 'steam' ? `${option.label} al vapor` : `${option.label} en iChef`;
    case 'none':
      return cooked ? `Preparar ${option.label.toLocaleLowerCase('es')}` : option.label;
  }
}

const emptyStep = (title: string, device: Device, instructions: string): ResolvedStep => ({
  title,
  device,
  instructions,
  additions: [],
  safety: [],
  usesBoneBroth: false,
});

const isSteamSetup = (step: ComponentStep) => step.mode === 'steam' && !step.minutesRange;

function machineOf(step: ComponentStep, grain: GrainMode | undefined): MachineSettings {
  const range = step.minutesRange;
  const durationSecondsRange = range ? ([range[0] * 60, range[1] * 60] as const) : null;
  return { ...(grain?.machine ?? STEAM_MACHINE), durationSecondsRange };
}

function sharedApplianceText(appliance: Appliance, previous: string): string {
  const after = previous.toLocaleLowerCase('es');
  return appliance === 'skillet' ? `Si usás la misma sartén, va después de: ${after}.` : `Va en otra tanda, después de: ${after}.`;
}

function mainSteps(recipe: Modular, selection: ModularSelection, preferred: ModularMethodId, servings: number): ResolvedStep[] {
  const parts = partsOf(recipe, selection, preferred);
  const seasoning = optionOf(recipe, selection, 'seasoning');
  const seasoningLines = scaled(seasoning?.lines ?? [], selection, servings);
  const oilUsers = parts.filter((p) => p.appliance === 'air_fryer' || p.appliance === 'skillet');
  const [first] = parts;
  // While the slow side cooks on its own appliance, the following parts can go on the others.
  const parallel = new Set<Part>();
  if (first?.appliance) {
    for (const part of parts.slice(1)) {
      if (part.appliance === null || part.appliance === first.appliance) break;
      parallel.add(part).add(first);
    }
  }

  const steps: ResolvedStep[] = [];
  const lastOn = new Map<Appliance, string>();
  let steamReady = false;
  let steamed = false;

  for (const part of parts) {
    const { option, method, appliance } = part;
    const addAt = method.steps.findIndex((s) => !isSteamSetup(s));
    const oilShares = recipe.base.map((l) => splitGrams(scaled([l], selection, servings)[0]?.grams ?? 0, oilUsers.length + 1));
    method.steps.forEach((raw, index) => {
      if (isSteamSetup(raw)) {
        if (steamReady) return;
        steamReady = true;
        const emptyJar = lastOn.has('ichef') ? 'Vaciá y enjuagá el vaso. ' : '';
        const setup = emptyStep('Preparar la vaporera', 'ichef', emptyJar + raw.instruction);
        setup.additions.push(water(STEAM_WATER_GRAMS));
        if (parallel.has(part) && part !== first) setup.parallelGroup = 'plato';
        steps.push(setup);
        return;
      }
      const cooks = raw.minutesRange !== undefined;
      const step = emptyStep(titleOf(option, raw, appliance !== null), DEVICE_BY_APPLIANCE[raw.appliance], raw.instruction);
      const text = [raw.instruction];
      const lines = scaled(option.lines, selection, servings);
      const grain = raw.mode === 'grain_or_pasta' ? GRAIN_MODES[lines[0]?.ingredientId ?? ''] : undefined;
      const place = raw.mode === 'steam' ? 'vaporera' : grain?.basket ? 'canasta' : undefined;

      if (index === addAt) {
        if (grain) step.additions.push(water(grain.waterGrams));
        step.additions.push(...lines.map((l) => toAddition(l, place)));
        const oilIndex = oilUsers.indexOf(part);
        if (oilIndex >= 0) {
          recipe.base.forEach((l, i) => step.additions.push(toAddition({ ...l, grams: oilShares[i]?.[oilIndex] ?? 0 })));
          if (!/aceite/i.test(raw.instruction)) {
            text.push(appliance === 'air_fryer' ? 'Pincelá con el aceite de este paso.' : 'Usá el aceite de este paso en la sartén.');
          }
        }
        if (part.slotId === 'protein' && seasoning) {
          step.additions.push(...seasoningLines.filter((l) => COOKED_SEASONING.has(l.ingredientId)).map((l) => toAddition(l, place)));
          if (seasoning.instruction) text.push(seasoning.instruction);
        }
      }

      if (cooks) {
        if (raw.appliance === 'ichef') {
          step.machine = machineOf(raw, grain);
          if (grain) text.push(grain.extra);
          step.safety.push(MODEL_CHECK);
        } else {
          if (raw.minutesRange) step.minutesRange = raw.minutesRange;
          if (raw.temperatureC !== undefined) step.temperatureC = raw.temperatureC;
          const heat = /fuego (medio-alto|medio)/.exec(raw.instruction)?.[1];
          if (heat) step.heat = heat;
        }
        const previous = lastOn.get(raw.appliance);
        if (previous) {
          text.push(sharedApplianceText(raw.appliance, previous));
          if (steamed && raw.mode === 'steam') text.push(`Antes, reponé el agua del vaso hasta ${String(STEAM_WATER_GRAMS)} g.`);
        }
        steamed ||= raw.mode === 'steam';
        lastOn.set(raw.appliance, option.label);
        if (servings > 1 && !grain && raw.appliance !== 'stovetop') {
          text.push(`Son ${String(servings)} porciones: si no entran en una sola capa, cociná en tandas.`);
        }
        if (part.reason) step.safety.push(part.reason);
        if (option.verify) step.verify = option.verify;
      }
      // The first part's setup has nothing running alongside it yet.
      if (parallel.has(part) && (cooks || part !== first)) step.parallelGroup = 'plato';
      step.instructions = text.join(' ');
      step.additions = step.additions.filter((a) => a.grams > 0);
      steps.push(step);
    });
  }

  const finish = emptyStep(
    'Terminar y servir',
    'sin_coccion',
    'Serví la proteína con la guarnición y los vegetales. Terminá el plato con los condimentos y el aceite de este paso.',
  );
  finish.additions = [
    ...seasoningLines.filter((l) => !COOKED_SEASONING.has(l.ingredientId)),
    ...scaled(recipe.base, selection, servings).map((l) => ({ ...l, grams: splitGrams(l.grams, oilUsers.length + 1).at(-1) ?? 0 })),
  ]
    .filter((l) => l.grams > 0)
    .map((l) => toAddition(l));
  return [...steps, finish];
}

export function modularSteps(recipe: Modular, selection: ModularSelection, method: ModularMethodId | null, servings: number): ResolvedStep[] {
  if (method) return mainSteps(recipe, selection, method, servings);
  const step = emptyStep('Preparar', 'sin_coccion', recipe.instruction ?? '');
  step.additions = modularLines(recipe, selection, servings).map((l) => toAddition(l));
  if (recipe.minutes !== null) step.minutes = recipe.minutes;
  return [step];
}

// Middle of each range, one batch after another per appliance; appliances run at the same time only when
// the plan marks it as parallel.
export function modularMinutes(recipe: Modular, selection: ModularSelection, method: ModularMethodId | null): number | null {
  if (!method) return recipe.minutes;
  const busy = new Map<Appliance, number>();
  for (const part of partsOf(recipe, selection, method)) {
    for (const step of part.method.steps) {
      if (step.minutesRange) busy.set(step.appliance, (busy.get(step.appliance) ?? 0) + (step.minutesRange[0] + step.minutesRange[1]) / 2);
    }
  }
  return Math.round(Math.max(...busy.values()));
}

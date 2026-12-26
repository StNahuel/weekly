import type { RawFixedMenu } from './fixedMenu.schema';
import { finishModular, lineReader, verifyText } from './normalizeModular';
import type { Appliance, Catalog, Modular, Plan, SlotOption } from './types';

type RawMain = RawFixedMenu['mainRecipes'][number];
type RawUse = RawMain['fixedIngredients'][number];

const APPLIANCES: Readonly<Record<RawMain['workflow']['fixedTasks'][number]['appliance'], Appliance>> = {
  air_fryer: 'air_fryer',
  ichef: 'ichef',
  stovetop_pot: 'stovetop',
  none: 'none',
};

const usesOf = (uses: readonly RawUse[]): ReadonlyMap<string, number> => new Map(uses.map((u) => [u.ingredientId, u.grams]));

function planOf(raw: RawMain): Plan {
  const { workflow } = raw;
  const plan: Plan = {
    prepMinutesRange: raw.prepMinutesRange,
    sidesReadyMinute: workflow.estimatedFixedSidesReadyMinute,
    tasks: workflow.fixedTasks.map((t) => {
      const appliance = APPLIANCES[t.appliance];
      if (appliance === 'air_fryer' && !t.beforeProtein) throw new Error(`${raw.id} ${t.id}: shares the basket and must go before the protein`);
      if ((appliance === 'ichef') !== (t.mode === 'steam')) throw new Error(`${raw.id} ${t.id}: the iChef only steams in the fixed menu`);
      return {
        label: t.label,
        appliance,
        startMinute: t.startOffsetMinutes,
        minutesRange: t.durationMinutesRange,
        uses: usesOf(t.ingredientUses),
        instruction: t.instruction,
        startsFromTheEnd: t.startWhen !== undefined,
        ...(typeof t.temperatureC === 'number' ? { temperatureC: t.temperatureC } : {}),
      };
    }),
    protein: { uses: usesOf(workflow.proteinTask.ingredientUses), instruction: workflow.proteinTask.instruction },
    serve: workflow.serve,
  };

  // The tasks share out the fixed ingredients: same ids, same total grams.
  const left = new Map(usesOf(raw.fixedIngredients));
  for (const uses of [...plan.tasks.map((t) => t.uses), plan.protein.uses]) {
    for (const [id, grams] of uses) left.set(id, (left.get(id) ?? 0) - grams);
  }
  for (const [id, grams] of left) {
    if (Math.abs(grams) > 1e-6) throw new Error(`${raw.id}: the tasks do not add up to the grams of "${id}"`);
  }
  return plan;
}

export function normalizeFixedMenu(raw: RawFixedMenu, catalog: Catalog, safetyNotes: readonly string[]): Modular[] {
  const line = lineReader(catalog);
  const proteins = raw.proteinOptions.map((p): SlotOption => {
    const { temperatureC, minutesRange, restMinutes = 0, instruction } = p.airFryer;
    const verify = verifyText(p.airFryer);
    if (!verify) throw new Error(`${p.id} has no doneness check`);
    return { id: p.id, label: p.label, lines: [line(p, p.id)], verify, airFryer: { temperatureC, minutesRange, restMinutes, instruction } };
  });

  return raw.mainRecipes.map((r, index) => {
    const options = proteins.filter((p) => r.allowedProteinOptionIds.includes(p.id));
    if (!options.some((o) => o.id === r.defaultProteinOptionId)) throw new Error(`${r.id}: unknown protein "${r.defaultProteinOptionId}"`);
    return finishModular(
      {
        id: r.id,
        title: r.title,
        category: 'principales',
        archived: false,
        isDefault: index === 0,
        slots: [{ id: 'protein', label: 'Proteína', defaultId: r.defaultProteinOptionId, options }],
        base: r.fixedIngredients.map((l) => line(l, r.id)),
        methods: [],
        plan: planOf(r),
        sideName: r.baseName,
        instruction: null,
        minutes: null,
        notes: [r.workflow.scheduleHint, ...safetyNotes],
      },
      catalog,
    );
  });
}

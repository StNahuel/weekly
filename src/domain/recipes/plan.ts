import { allocateGrams, DEVICE_BY_APPLIANCE, emptyStep, heatOf, middle, STEAM_WATER_GRAMS, steamMachine, toAddition, water } from './cooking';
import type { ResolvedStep } from './resolve';
import type { AirFryerProtein, Line, Plan, PlanTask, SlotOption } from './types';

// The single cooking plan of a fixed main: its own tasks plus the chosen protein, always in the air fryer.
// Assumes one air fryer basket: vegetables roasted there finish and leave before the raw protein goes in.

type PlanProtein = SlotOption & { airFryer: AirFryerProtein };

export type Schedule = { taskStarts: number[]; proteinStart: number; proteinMinutes: number; end: number };

const roastsFirst = (task: PlanTask) => task.appliance === 'air_fryer';

// Minutes count from the end of the prep and use the middle of each range: they are estimates, never a
// doneness check.
export function schedulePlan(plan: Plan, protein: PlanProtein): Schedule {
  const proteinMinutes = middle(protein.airFryer.minutesRange) + protein.airFryer.restMinutes;
  const roastMinutes = plan.tasks.filter(roastsFirst).reduce((sum, t) => sum + middle(t.minutesRange), 0);
  const hasCookedSide = plan.tasks.some((t) => t.appliance !== 'none');
  const ready = hasCookedSide ? plan.sidesReadyMinute : 0;

  const taskStarts = plan.tasks.map((t) => (t.startsFromTheEnd ? Math.max(0, ready - roastMinutes - proteinMinutes) : t.startMinute));
  const ends = plan.tasks.map((t, i) => (taskStarts[i] ?? 0) + middle(t.minutesRange));
  const basketFree = Math.max(0, ...ends.filter((_, i) => plan.tasks[i] && roastsFirst(plan.tasks[i])));
  const proteinStart = Math.max(0, ready - proteinMinutes, basketFree);
  return { taskStarts, proteinStart, proteinMinutes, end: Math.max(ready, proteinStart + proteinMinutes, ...ends) };
}

export function planMinutes(plan: Plan, protein: PlanProtein): number {
  return Math.round(middle(plan.prepMinutesRange) + schedulePlan(plan, protein).end);
}

// What the instructions add once the food is cooked.
const FINISHERS = new Set(['lemon_juice', 'oregano_fresh', 'basil_fresh', 'soy_sauce', 'ginger']);

const STEAM_CHECK =
  'Sin probar en tu iChef: confirmá en el manual el programa de vapor, los accesorios y el agua mínima. Si tu modelo no cocina al vapor, usá una vaporera o un colador sobre una olla tapada con unos 3 cm de agua hirviendo, hasta que esté tierno.';

const about = (minutes: number) => `unos ${String(Math.round(minutes))} min`;

function batchText(servings: number, where: string): string {
  return `Son ${String(servings)} porciones: si no entran en ${where}, cociná en tandas y sumá ese tiempo.`;
}

function prepStep(plan: Plan): ResolvedStep {
  const cookedSide = plan.tasks.some((t) => t.appliance !== 'none');
  const step = emptyStep(
    'Preparación previa',
    'sin_coccion',
    [
      cookedSide ? 'Lavá y cortá primero los vegetales.' : 'Dejá a mano lo de la ensalada: la armás mientras se cocina la proteína.',
      'En otra tabla y con otro cuchillo, secá la proteína ya descongelada.',
      'Lavate las manos y limpiá la mesada antes de seguir.',
    ].join(' '),
  );
  step.minutesRange = plan.prepMinutesRange;
  return step;
}

export function planSteps(plan: Plan, protein: PlanProtein, lines: readonly Line[], servings: number): ResolvedStep[] {
  const { taskStarts, proteinStart, proteinMinutes } = schedulePlan(plan, protein);

  // The uses only distribute the plate's ingredients; edited or scaled grams keep the same proportions.
  const shares = new Map(
    lines.map((line) => {
      const weights = [...plan.tasks.map((t) => t.uses), plan.protein.uses].map((uses) => uses.get(line.ingredientId) ?? 0);
      const users = weights.flatMap((w, i) => (w > 0 ? [i] : []));
      const grams = allocateGrams(line.grams, users.map((i) => weights[i] ?? 0));
      return [line.ingredientId, new Map(users.map((user, i) => [user, grams[i] ?? 0]))] as const;
    }),
  );
  const additionsOf = (index: number, steam: boolean, cooks: boolean) =>
    lines.flatMap((line) => {
      const grams = shares.get(line.ingredientId)?.get(index) ?? 0;
      if (grams <= 0) return [];
      const finishes = cooks && (FINISHERS.has(line.ingredientId) || (steam && line.ingredientId === 'olive_oil'));
      return [toAddition({ ...line, grams }, finishes ? 'final' : steam ? 'vaporera' : undefined)];
    });

  const timed = plan.tasks.map((task, index) => {
    const start = taskStarts[index] ?? 0;
    const steam = task.appliance === 'ichef';
    const step = emptyStep(task.label, DEVICE_BY_APPLIANCE[task.appliance], task.instruction);
    const text = [task.instruction];
    step.additions = additionsOf(index, steam, task.appliance !== 'none');
    if (steam) {
      step.additions.unshift(water(STEAM_WATER_GRAMS));
      step.machine = steamMachine(task.minutesRange);
      step.safety.push(STEAM_CHECK);
      if (servings > 1) text.push(batchText(servings, 'la vaporera sin tapar el paso del vapor'), 'Reponé el agua del vaso entre tandas.');
    } else {
      step.minutesRange = task.minutesRange;
      if (task.temperatureC !== undefined) step.temperatureC = task.temperatureC;
      const heat = heatOf(task.instruction);
      if (heat) step.heat = heat;
      if (task.appliance === 'air_fryer' && servings > 1) text.push(batchText(servings, 'una sola capa'));
    }
    if (task.startsFromTheEnd && start > 0) step.startWhen = `Cuando a la olla le falten ${about(plan.sidesReadyMinute - start)}`;
    else if (start > 0) step.startWhen = 'Mientras tanto';
    else step.startWhen = index === 0 ? 'Empezá por acá' : 'Al mismo tiempo';
    step.instructions = text.join(' ');
    return { start, step };
  });

  const { airFryer, label } = protein;
  const proteinStep = emptyStep(`${label} en air fryer`, 'air_fryer', '');
  const chosen = new Set(protein.lines.map((l) => l.ingredientId));
  proteinStep.additions = [...lines.filter((l) => chosen.has(l.ingredientId)).map((l) => toAddition(l)), ...additionsOf(plan.tasks.length, false, true)];
  proteinStep.minutesRange = airFryer.minutesRange;
  proteinStep.temperatureC = airFryer.temperatureC;
  if (protein.verify) proteinStep.verify = protein.verify;
  proteinStep.instructions = [airFryer.instruction, plan.protein.instruction, ...(servings > 1 ? [batchText(servings, 'una sola capa')] : [])].join(' ');
  const waitsForBasket = plan.tasks.some(roastsFirst);
  if (waitsForBasket) proteinStep.startWhen = 'Cuando las verduras ya estén en un plato limpio';
  else if (proteinStart > 0) proteinStep.startWhen = `Cuando a la guarnición le falten ${about(proteinMinutes)}`;
  else proteinStep.startWhen = plan.tasks.some((t) => t.appliance !== 'none') ? 'Al mismo tiempo' : 'Empezá por acá';
  timed.push({ start: proteinStart, step: proteinStep });

  const cooking = timed
    .sort((a, b) => a.start - b.start)
    .map(({ start, step }): ResolvedStep => ({ ...step, startMinute: Math.round(start), parallelGroup: 'plato' }));
  return [prepStep(plan), ...cooking, emptyStep('Servir', 'sin_coccion', plan.serve)];
}

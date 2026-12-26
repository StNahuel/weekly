import { z } from 'zod';
import { WEIGHT_BASES } from './types';

// Only the fields the app reads from data/fixed-menu.json; Zod strips the rest.

const id = z.string().min(1);
const text = z.string().min(1);
const range = z.tuple([z.number().positive(), z.number().positive()]);
const uses = z.array(z.object({ ingredientId: id, grams: z.number().positive() }));

export const rawFixedMenuSchema = z.object({
  schemaVersion: z.literal('3.0.0-fixed-recipes-protein-swap'),
  proteinOptions: z
    .array(
      z.object({
        id,
        label: text,
        ingredientId: id,
        grams: z.number().positive(),
        weightBasis: z.enum(WEIGHT_BASES),
        airFryer: z.object({
          temperatureC: z.number().positive(),
          minutesRange: range,
          internalTemperatureC: z.number().optional(),
          restMinutes: z.number().positive().optional(),
          groundMeatTemperatureC: z.number().optional(),
          doneness: text.optional(),
          instruction: text,
        }),
      }),
    )
    .min(1),
  mainRecipes: z
    .array(
      z.object({
        id,
        title: text,
        baseName: text,
        defaultProteinOptionId: id,
        allowedProteinOptionIds: z.array(id).min(1),
        fixedIngredients: uses.min(1),
        prepMinutesRange: range,
        workflow: z.object({
          estimatedFixedSidesReadyMinute: z.number().nonnegative(),
          scheduleHint: text,
          fixedTasks: z
            .array(
              z.object({
                id,
                // No skillet here: the fixed menu never cooks in a pan.
                appliance: z.enum(['air_fryer', 'ichef', 'stovetop_pot', 'none']),
                label: text,
                startOffsetMinutes: z.number().nonnegative(),
                durationMinutesRange: range,
                temperatureC: z.number().nullable().optional(),
                mode: z.literal('steam').optional(),
                ingredientUses: uses.min(1),
                instruction: text,
                beforeProtein: z.boolean().optional(),
                startWhen: text.optional(),
              }),
            )
            .min(1),
          proteinTask: z.object({ appliance: z.literal('air_fryer'), ingredientUses: uses, instruction: text }),
          serve: text,
        }),
      }),
    )
    .min(1),
});

export type RawFixedMenu = z.infer<typeof rawFixedMenuSchema>;

import { z } from 'zod';
import { MAIN_SLOTS, WEIGHT_BASES } from './types';
import { rawCatalogItemSchema } from './raw.schema';

// Only the fields the app reads from data/modular-catalog.json; Zod strips the rest.

const id = z.string().min(1);
const range = z.tuple([z.number().positive(), z.number().positive()]);
const methodId = z.enum(['air_fryer', 'skillet', 'ichef']);

const lineSchema = z.object({ ingredientId: id, grams: z.number().positive(), weightBasis: z.enum(WEIGHT_BASES).optional() });

const stepSchema = z.object({
  instruction: z.string().min(1),
  minutesRange: range.optional(),
  temperatureC: z.number().optional(),
  appliance: z.enum(['air_fryer', 'skillet', 'stovetop', 'ichef', 'none']).optional(),
  mode: z.enum(['steam', 'grain_or_pasta']).optional(),
});

const methodSchema = z.object({
  status: z.enum(['suggested', 'verify_appliance', 'hybrid', 'no_cook']),
  steps: z.array(stepSchema).min(1).optional(),
  fallbackMethod: methodId.optional(),
  reason: z.string().optional(),
});

const componentSchema = z.object({
  id,
  label: z.string().min(1),
  ingredients: z.array(lineSchema).min(1),
  methods: z.object({ air_fryer: methodSchema, skillet: methodSchema, ichef: methodSchema }),
  safety: z
    .object({
      internalTemperatureC: z.number().optional(),
      restMinutes: z.number().optional(),
      doneness: z.string().optional(),
    })
    .optional(),
});

const fruitSlotSchema = z.object({ defaultId: id, allowedIds: z.array(id).min(1) });

const simplePresetSchema = z.object({
  id,
  label: z.string().min(1),
  ingredients: z.array(lineSchema).min(1),
  fruitSlot: fruitSlotSchema.optional(),
  instruction: z.string().min(1),
  minutes: z.number().positive().optional(),
  default: z.boolean().optional(),
});

export const rawModularSchema = z.object({
  schemaVersion: z.literal('1.0.0-modular-overlay'),
  ingredientCatalog: z.array(rawCatalogItemSchema).min(1),
  methods: z.array(z.object({ id: methodId, label: z.string().min(1) })).length(3),
  sharedMainIngredients: z.array(lineSchema).min(1),
  components: z.object({
    proteins: z.array(componentSchema).min(1),
    carbs: z.array(componentSchema).min(1),
    vegetableMixes: z.array(componentSchema).min(1),
    seasoningProfiles: z
      .array(z.object({ id, label: z.string().min(1), ingredients: z.array(lineSchema).min(1), instruction: z.string().min(1) }))
      .min(1),
    fruitOptions: z.array(z.object({ id, label: z.string().min(1), ingredients: z.array(lineSchema).min(1) })).min(1),
  }),
  mainPresets: z.array(z.object({ id, label: z.string().min(1), slots: z.record(z.enum(MAIN_SLOTS), id) })).min(1),
  breakfastPresets: z.array(simplePresetSchema).min(1),
  snackPresets: z.array(simplePresetSchema).min(1),
  dailySupplements: z
    .array(z.object({ id, label: z.string().min(1), ingredients: z.array(lineSchema).length(1), doseRangeG: range }))
    .length(1),
  foodSafety: z.object({ general: z.array(z.string().min(1)) }),
});

export type RawModular = z.infer<typeof rawModularSchema>;
export type RawComponent = z.infer<typeof componentSchema>;

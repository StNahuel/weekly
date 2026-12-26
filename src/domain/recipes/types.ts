export const CATEGORIES = ['desayunos', 'principales', 'meriendas', 'jugos'] as const;
export type Category = (typeof CATEGORIES)[number];

export const DEVICES = ['ichef', 'air_fryer', 'hornalla', 'sin_coccion'] as const;
export type Device = (typeof DEVICES)[number];

export const BROTH_TYPES = ['vegetable_concentrate', 'bone_ready'] as const;
export type BrothType = (typeof BROTH_TYPES)[number];

export const SHOP_SECTIONS = [
  'Verdulería',
  'Frutería',
  'Carnicería',
  'Pescadería',
  'Lácteos y huevos',
  'Almacén',
  'Condimentos',
  'Congelados',
  'Suplementos',
] as const;
export type ShopSection = (typeof SHOP_SECTIONS)[number];

// What the grams are weighed as: raw, dry, cooked and drained… Never add grams across bases.
export const WEIGHT_BASES = ['raw', 'dry', 'cooked_drained', 'ready', 'edible', 'powder', 'as_purchased'] as const;
export type WeightBasis = (typeof WEIGHT_BASES)[number];

export type Macros = { kcal: number; protein: number; carbs: number; fat: number; fiber?: number | undefined };

export type CatalogItem = {
  id: string;
  name: string;
  // null for water/ice: weighed in steps but never bought.
  section: ShopSection | null;
  weightBasis?: WeightBasis;
  macrosPer100g: Macros | null;
};

export type Catalog = ReadonlyMap<string, CatalogItem>;

export type AdditionPlace = 'canasta' | 'vaporera';

export type Addition = {
  ingredientId: string;
  name: string;
  grams: number;
  optional: boolean;
  fixed?: boolean;
  place?: AdditionPlace;
};

export type MachineSettings = {
  durationSecondsRange: readonly [number, number] | null;
  temperatureCRange: readonly [number, number] | null;
  speed: { mode: 'numeric' | 'gradual' | 'manual'; value: number | null };
  reverseIfSupported: boolean;
  steam?: boolean | undefined;
  accessories?: string[] | undefined;
  sourceSettingsText?: string;
};

export type Step = {
  title: string;
  device: Device;
  instructions: string;
  additions: Addition[];
  minutes?: number;
  minutesRange?: readonly [number, number];
  temperatureC?: number;
  heat?: string;
  verify?: string;
  parallelGroup?: string;
  machine?: MachineSettings;
  safety: string[];
  boneAlternative?: { replaces: string[]; additions: Addition[] };
};

type RecipeBase = {
  id: string;
  title: string;
  category: Category;
  baseServings: number;
  devices: Device[];
  notes: string[];
  searchText: string;
  // Replaced by the modular catalog: hidden from the default lists, still resolvable everywhere.
  archived: boolean;
};

export type PlateMethodId = 'ichef' | 'original';

export type PlateMethod = { id: PlateMethodId; title: string; summary: string | null; minutes: number; steps: Step[] };

export type Plate = RecipeBase & {
  kind: 'plate';
  subtype: string | null;
  minutes: number;
  // The original steps; every method adds the same ingredients and grams (water aside).
  steps: Step[];
  // "Con iChef" first when the recipe has one, then the original.
  methods: PlateMethod[];
  referenceKcal: number;
};

export type ProteinOption = {
  id: string;
  title: string;
  steps: Step[];
  minutes: number;
  // The JSON marks beef and tuna as occasional; the randomizer skips them.
  randomEligible: boolean;
};

export type Soup = {
  id: string;
  title: string;
  cuisine: string;
  description: string;
  texture: string;
  notes: string[];
  baseServings: number;
  scaleServings: number[];
  minutes: number;
  defaultBroth: BrothType;
  steps: Step[];
};

export type SoupMeal = RecipeBase & {
  kind: 'soupMeal';
  minutesWithPreparedSoup: number;
  minutesMakingSoup: number;
  defaultProteinId: string;
  proteins: ProteinOption[];
  soup: Soup;
};

export const MAIN_SLOTS = ['protein', 'carb', 'vegetables', 'seasoning'] as const;
export const SLOTS = [...MAIN_SLOTS, 'fruit'] as const;
export type SlotId = (typeof SLOTS)[number];

export const MODULAR_METHODS = ['air_fryer', 'skillet', 'ichef'] as const;
export type ModularMethodId = (typeof MODULAR_METHODS)[number];

export type Line = { ingredientId: string; name: string; grams: number };

export type Appliance = 'air_fryer' | 'skillet' | 'stovetop' | 'ichef' | 'none';

export type ComponentStep = {
  instruction: string;
  appliance: Appliance;
  minutesRange?: readonly [number, number];
  temperatureC?: number;
  mode?: 'steam' | 'grain_or_pasta';
};

export type ComponentMethod = {
  status: 'suggested' | 'verify_appliance' | 'hybrid' | 'no_cook';
  steps: ComponentStep[];
  fallback?: ModularMethodId;
  reason?: string;
};

export type SlotOption = {
  id: string;
  label: string;
  lines: Line[];
  // Seasoning and fruit have none.
  methods?: Readonly<Record<ModularMethodId, ComponentMethod>>;
  verify?: string;
  instruction?: string;
};

export type Slot = { id: SlotId; label: string; defaultId: string; options: SlotOption[] };

// A plate, breakfast or snack put together from independent slots; the preset only sets the defaults.
export type Modular = RecipeBase & {
  kind: 'modular';
  isDefault: boolean;
  slots: Slot[];
  // Ingredients outside the slots: the plate's single olive oil, or the yogurt and whey of a breakfast.
  base: Line[];
  // Empty when nothing is cooked.
  methods: { id: ModularMethodId; label: string }[];
  instruction: string | null;
  minutes: number | null;
  referenceKcal: number;
};

// Grams are per portion and apply before scaling.
export type ModularSelection = { slots: Partial<Record<SlotId, string>>; grams: Record<string, number> };

export type Supplement = { ingredientId: string; label: string; gramsPerDay: number; doseRangeG: readonly [number, number] };

export type Recipe = Plate | SoupMeal | Modular;

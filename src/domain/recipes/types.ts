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

// "final": goes in once the food of the step is cooked.
export type AdditionPlace = 'canasta' | 'vaporera' | 'final';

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
  // Fixed menu only: estimated minute after the prep, and the cue that really decides when to start.
  startMinute?: number;
  startWhen?: string;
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
  // Replaced by a newer catalog: hidden from the default lists, still resolvable everywhere.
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
  // How a protein of the fixed menu is cooked.
  airFryer?: AirFryerProtein;
};

export type AirFryerProtein = {
  temperatureC: number;
  minutesRange: readonly [number, number];
  restMinutes: number;
  instruction: string;
};

// Grams per ingredient id. They distribute the plate's fixed ingredients and are never added to them.
export type Uses = ReadonlyMap<string, number>;

export type PlanTask = {
  label: string;
  appliance: Appliance;
  startMinute: number;
  // Starts counting back from the moment the slow side is ready instead of at startMinute.
  startsFromTheEnd: boolean;
  minutesRange: readonly [number, number];
  temperatureC?: number;
  uses: Uses;
  instruction: string;
};

export type Plan = {
  prepMinutesRange: readonly [number, number];
  sidesReadyMinute: number;
  tasks: PlanTask[];
  protein: { uses: Uses; instruction: string };
  serve: string;
};

export type Slot = { id: SlotId; label: string; defaultId: string; options: SlotOption[] };

// A base with interchangeable slots: a fixed main (protein), a breakfast or snack (fruit), or an archived
// modular plate (four slots).
export type Modular = RecipeBase & {
  kind: 'modular';
  isDefault: boolean;
  slots: Slot[];
  // Ingredients outside the slots: all but the protein of a fixed main, the archived plate's single olive oil,
  // or the yogurt and whey of a breakfast.
  base: Line[];
  // Only archived modular plates offer methods.
  methods: { id: ModularMethodId; label: string }[];
  // Fixed mains only: the cooking plan, and the side's description for the title after a protein swap.
  plan?: Plan;
  sideName?: string;
  instruction: string | null;
  minutes: number | null;
  referenceKcal: number;
};

// Grams are per portion and apply before scaling.
export type ModularSelection = { slots: Partial<Record<SlotId, string>>; grams: Record<string, number> };

export type Supplement = { ingredientId: string; label: string; gramsPerDay: number; doseRangeG: readonly [number, number] };

export type Recipe = Plate | SoupMeal | Modular;

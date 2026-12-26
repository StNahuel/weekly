# Data notes

How the recipe data is read, and what the app changes on the way in. `data/recetario.json` ships unchanged.

## Fixed menu

`data/fixed-menu.json` holds the `proteinOptions` and `mainRecipes` of the supplied `fixed_protein_swap_catalog_2027.json`. The rest of that file (ingredient catalog, breakfasts, snacks, fruit, creatine, food safety) is identical to `modular-catalog.json`, so it is not repeated. No ids, grams, times or temperatures changed. Text edits:
- the seven protein-task instructions no longer say "aplicá los parámetros seleccionados", because the step shows them;
- shrimp gained the doneness text the modular catalog already had.

What the app does with it:
- **Ingredients**: `fixedIngredients` + one protein. Seed loading fails if the tasks' `ingredientUses` do not add up to the fixed grams. Edited or scaled grams are shared out in the same proportions.
- **Title**: the supplied one with the usual protein; otherwise "Proteína con <baseName>".
- **Schedule** (`plan.ts`), in minutes after the prep, using the middle of each range: the protein starts at `sides ready − protein time − rest`, never before roasted vegetables leave the basket, and at 0 with a cold side. Vegetables with `startWhen` count back from the rice. The total is the middle of the prep range plus the critical path. One basket is assumed, and extra batches are mentioned, not timed.
- **iChef**: the file leaves speed and temperature open. The steam step uses the manufacturer's portal recipe in `docs/ICHEF_REFERENCE.md` (750 g water, al vapor, vel. 1), says it is untested on this device, and gives steaming over a pot as the fallback.
- **Previous plates**: the six modular presets are archived under "Anteriores" with their selectors, so saved lists keep resolving. Nothing is remapped to a fixed main and no migration runs. New shopping entries store the chosen ids even when they are the defaults.
- **Not used**: `mealRules`, `workflowContract` and `estimatedProteinG`.

Fields of `data/*.json` that no schema reads are dropped from the bundle by `slimData` in `vite.config.ts`; the files keep them.

## Modular catalog

Its breakfasts, snacks, fruit and creatine are current; its mains are archived.


`data/modular-catalog.json` is the supplied `modular_meal_catalog_2027.json` with these text edits (no ids, grams, times or macros changed):
- "Cociná el pasta" → "Cociná la pasta", and the pasta fallback note talks about pasta instead of "el grano seco";
- the iChef rice and pasta steps no longer say "con la cantidad de agua del envase", because the step shows the fixed basket or jar water;
- a person's name was removed from `sourceNotes` (the repository is public).

What the app adds when it reads it:
- **Ingredients**: only `wholewheat_pasta_dry` and `creatine_monohydrate` are new. For ids already in the book, the book's name, section and macros win; the catalog only fills in a missing weight basis, and a conflicting one fails seed loading.
- **Archived recipes**: the previous plates, breakfasts and snacks keep their ids and data and move to the "Anteriores" filter. Soups and juices are untouched.
- **"Fruta" snack**: `snack_fruit`, built from the catalog's fruit options, covers fruit on its own or after a meal.
- **Title**: the preset's name only while its four slots are unchanged; otherwise "Proteína con guarnición, vegetales".
- **Order**: side, protein, cooked vegetables, cold parts, serving. Components on the same appliance go in successive batches; they are marked parallel only when the first one runs on a different appliance. The minutes shown add the middle of each range per appliance.
- **Oil**: the 10 g are split in half-gram steps between the parts cooked in the air fryer or pan and the finish, and always add up to the plate's total.
- **Seasoning**: garlic, ginger and pepper go in with the protein; the rest finishes the plate.
- **iChef**: the catalog leaves mode and speed open. The app fills them from `docs/ICHEF_REFERENCE.md`, as the existing iChef variants do (steam: 750 g water, vel. 1; rice in the basket: 1000 g, 100 °C, vel. 2; pasta: 1500 g, 95 °C, 0.3 Reversa). Every such step says it is untested on this device and points to Sartén / hornalla.
- **Creatine** is never part of a recipe or of the macros. It is a number of days on the shopping list.
- **Not used**: `mealRules`, `status` and the energy notes. The app has no calorie target, day plan or meal slots, and none were added.

## Categories and the "Ligero" filter

The four JSON categories map one to one to the four choices on Elegir (`principales` is shown as "Almuerzo / Cena"). With "Ligero" off, Elegir draws only the seven fixed mains. "Ligero" switches to soup + protein meals (`caldo_con_proteina`, roughly 300–440 kcal) and any plate whose reference kcal is ≤ 450. No main is that light, so in practice Ligero means the 17 soup meals.

## Devices

Steps use 13 device names. The app groups them into four: `iChef` → iChef; `air_fryer` → Air fryer; `hornalla`, `hornalla_sarten`, `hornalla_o_pava` → Hornalla; `sin cocción`, `bol`, `mesa`, `tabla`, `shaker`, `vaso_*`, `jarra_o_vaso` → Sin cocción. An unknown device name fails seed loading. Recipe cards list "Sin cocción" only when nothing in the recipe is cooked. The JSON also allows `horno_electrico` (in `batchOption` notes) but no step uses it.

## Instructions

149 of 260 top-level steps (and most soup steps) start with "Agregar: Papa pelada 330 g; Romero fresco 3 g; …" before the actual instruction. The segments are exactly the step additions, so `cleanInstructions` drops them and the UI renders the additions (scaled) as the ingredient list. Grams mentioned later in free text (e.g. "pesar 220 g de pulpa asada", "60 g para 3 porciones") are left as written and do not scale.

## Soup meals

- Steps: the JSON's three top-level steps for these meals only point to `embeddedSoup.steps` and `proteinOptions[].steps`; the app renders the soup steps followed by the chosen protein's steps instead.
- Portions: the soup's base is 3 portions; for N plates the soup is scaled to N portions (`roundGrams(grams × N / 3)`) and the protein to N × its grams.
- Broth: a step's `alternativeForBoneBroth.additions` replace the ingredients listed in `replaces` when bone broth is chosen. The alternative's free-text instructions (written for 3 portions) are not shown; a generic bone-broth note is.
- Optional ingredients (only Thai edamame) are excluded unless chosen; a step that only adds an optional ingredient is skipped.
- Random protein: options whose `occasion` is not `habitual` (beef: "limitar frecuencia semanal"; tuna: "ocasional") are never drawn, but can be chosen.

## Nutrition

Per-portion estimates are recomputed from the catalog (`macrosPer100g × grams / 100`) for the resolved ingredients, so they follow the selected protein, broth, optional ingredient and portions. They can differ slightly from the JSON's precomputed `nutrition` values. Items with `macrosPer100g: null` (FONDO concentrate, ready bone broth) are listed as missing, never counted as zero.

## Shop sections

Catalog categories are normalized into nine sections (Verdulería, Frutería, Carnicería, Pescadería, Lácteos y huevos, Almacén, Condimentos, Congelados, Suplementos). 31 ingredients whose category is just "Ingrediente" are assigned by id in `normalize.ts` (e.g. corvina → Pescadería, shiitake → Verdulería, curry paste → Almacén). Water and ice are never listed.

## Migration from earlier versions

Dexie v3 keeps each soup's broth choice (old id `miso` → `soup_miso`; Thai legume `edamame` → optional edamame on) and the text-size setting; v4 drops the planner tables (profile, days). Daily plans, favorites and the old shopping plan are discarded. Backups from earlier versions are rejected on import.

## "Con iChef" variants

`data/ichef-variants.json` re-plans plates to use the iChef the way the manufacturer's own recipes do (see `docs/ICHEF_REFERENCE.md`, built from the public portal at recetas.ichef.com.uy):
- rice and eggs in the **cooking basket** with plenty of water;
- potatoes, vegetables and fish in the **vaporera** above the jar, often while rice or a sauce cooks below;
- sauces with a 120 °C sofrito;
- pasta with 0.3 Reversa;
- shrimp and gently browned chicken in the jar when that suits the dish;
- dressings, cold blending for juices, 80 °C water for green tea.

Crisp searing stays in the air fryer, wok or sartén, running in parallel (`parallelGroup`).

The validator (`scripts/validate-ichef-variants.py`) enforces these rules:
- same ingredients and grams per ingredient as the original recipe (one portion); only `water`/`ice` may change;
- basket and steamer water is marked `fixed`, so it stays at the portal amount (≈ 700–1500 g) for 1–4 portions instead of scaling;
- food in the basket or steamer carries `place`, and steamer food doesn't count toward the jar's MAX warning;
- iChef settings stay within portal practice: 37–160 °C or steam mode; speeds 0.3 or 0.5–10; speed ≤ 3.5 with heat or steam; gradual blending only below 90 °C without heat;
- every hot or steam step has a safety note, and doneness checks are kept.

These settings follow the portal's patterns but were not tested on the user's own iChef. Soup + protein meals have no variant: they already cook the soup in the iChef and the protein in parallel. Recipes where the iChef adds nothing are listed under `skipped` with a reason.

## Step fixes

`data/step-fixes.json` corrects individual cooking steps of `recetario.json` found wrong in review: times, temperatures, doneness checks, unsafe or impossible iChef settings, and instructions that contradict the structured fields. Each fix names the recipe, the part (`main`, `soup`, `protein:<id>`), the 1-based step and a reason. Fixes can't change ingredients or grams. The app applies them at load and `recetario.json` stays unchanged.

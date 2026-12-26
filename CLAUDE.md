# weekly — recipe book PWA (V4 specification: V3 recipe book + modular meals; supersedes the V1 planner and V2 "Hoy + Sopas" specs)

A private, Spanish-language (`es-UY`), iPhone-first, offline PWA for one person in Uruguay. It is a **decision-reduction recipe book**, not a planner, calorie tracker or coach: pick what kind of preparation you want, get a random recipe, swipe until one fits, cook it step by step, and build a shopping list from the meals you plan to cook.

## Source data

- `data/modular-catalog.json` is the source of the current mains, breakfasts and snacks: 4 proteins × 6 sides × 6 vegetable mixes × 4 seasonings, six presets that only set the defaults, one shared olive-oil allowance per plate, two breakfasts and three snacks with a swappable fruit. Never store combinations as recipes; resolve them in `src/domain/recipes/modular.ts`. See `docs/ADAPTATIONS.md` for the few texts that differ from the supplied file.
- `data/recetario.json` holds the soups, the juices, the ingredient catalog and the previous plates, breakfasts and snacks (schema `4.x`). Those previous recipes are `archived`: out of the default lists and the randomizer, reachable under **Anteriores**, and still resolvable in saved shopping lists. Never delete them. Ship the file unchanged; adapt in `src/domain/recipes/normalize.ts`, never by editing the JSON by hand.
- `data/ichef-variants.json` holds the "Con iChef" methods: alternative step plans for plates that move work to the iChef and run it in parallel with the air fryer or hornalla. Each variant must add exactly the same ingredients and grams as the original (only water and ice may differ), so shopping and nutrition never change; recipes where the iChef adds nothing are listed in `skipped` with a reason. Check edits with `python3 -I scripts/validate-ichef-variants.py data/ichef-variants.json`; the app also refuses to load a variant whose grams drift. iChef settings must follow `docs/ICHEF_REFERENCE.md` (patterns from the official portal recetas.ichef.com.uy: cooking basket, vaporera, 120 °C sofrito, 0.3 Reversa, fixed basket/steamer water); they are not tested on the user's device.
- `data/step-fixes.json` holds reviewed corrections to cooking steps of `recetario.json` (never grams); validate with `--fixes`.
- `source/original_ichef_recetario.html` is kept only as a reference for the original soup book.
- Do not invent recipes, ingredients or grams. Turmeric stays out of every recipe; curry paste may contain it (check the label).

## Product scope

1. **Elegir** (landing): choose Desayuno, Almuerzo / Cena, Merienda or Jugo. The first card is the usual one (Pollo mediterráneo, Bowl de yogur); then random. Almuerzo / Cena draws the modular presets; its **Ligero** toggle switches to soup + protein meals (and any plate ≤ 450 kcal). Show one recipe card; **swipe left = otra receta, swipe right = ver la preparación**, with equivalent buttons. Avoid repeating recently seen recipes. For soup meals, the protein is drawn among the usual options (beef and tuna are occasional and not drawn).
2. **Recetas**: full list with search (title, soup, ingredients; accent-insensitive) and filters by category, **Sopas** (opens soup only), **Con iChef** and **Anteriores** (archived recipes).
3. **Recipe detail**: modular plates let you change protein, side, vegetables and seasoning independently (the title follows), pick the preferred method (Air Fryer, Sartén / hornalla, iChef) and adjust grams per portion; breakfasts and snacks change the fruit. "Cómo prepararla" selector (archived plates: **Con iChef** by default when a variant exists, or **Original**; soup meals: **Sopa + proteína** or **Solo la sopa**), ingredients with grams for 1–4 portions, a step plan that marks parallel steps, then "Cocinar paso a paso". Soup meals (`caldo_con_proteina`) let you pick the protein, the broth (FONDO vegetal concentrate **or** ready bone broth, never both) and the optional ingredient (Thai edamame). Nutrition per portion stays collapsed under "Ver nutrición estimada"; unknown macros (FONDO, broth) are listed, never counted as zero.
4. **Kitchen mode**: one step per screen. Every step shows the device (iChef, Air fryer, Hornalla, Sin cocción), each ingredient added in that step with grams, the instruction, and the device settings (iChef time/temperature/speed/reverse + original text; air fryer minutes and °C; hornalla minutes and heat), plus verify (internal temperature) and safety notes. Soup meals run the soup steps first, then the protein. Steps sharing a `parallelGroup` are flagged ("Programala y seguí con el paso siguiente", "Mientras tanto, en paralelo"). iChef settings are home-authored and unverified: label them indicative.
5. **Compras**: add 1–N meals from the catalog (with portions and protein), get a consolidated list in grams grouped by shop section, with persistent checkboxes. Soup portions of the same soup are cooked in batches of at most 4 (5 → 3 + 2). Water and ice are never listed. Modular meals can be changed in place. Creatine is optional and counted per day of the plan, never per meal.
6. **Ajustes** (icon on Elegir): larger text, JSON backup export/import (schema-versioned, Zod-validated, explicit confirmation before replacing).

Out of scope: daily planning, day types, schedules, meal times, calorie targets or rebalancing, social dinners, favorites, notifications, tracking of any kind, accounts, backend, AI, analytics.

## Engineering

- Vite + React + strict TypeScript + Tailwind 4, Dexie (IndexedDB) with versioned migrations, `vite-plugin-pwa`, Zod. All data ships in the bundle; no network after the first load.
- One resolver (`resolveRecipe` / `soupSteps` in `src/domain/recipes/resolve.ts`, `modularLines` / `modularSteps` in `modular.ts`) feeds the detail, kitchen mode, nutrition and shopping list, so grams never disagree. Scaling uses `roundGrams` (≥10 g → 1 g, ≥1 g → 0.5 g, else 0.1 g); modular meals multiply exactly and round only on screen.
- Dexie: v3 migrates soup broth preferences to the embedded soup ids and the text-size setting to `meta`; v4 drops the planner tables. Never edit a shipped version. New optional fields in a record need no version; backups are schema v4 and v3 files still import.
- UI copy in Spanish; code and developer docs in English. Mobile-first (375–430 px), 44 px touch targets, safe-area padding, accessible names.

## Process

No automated test suite, by choice: this is a one-user app and tests slow iteration down. Do not add Vitest, Testing Library or test files. The gate is `pnpm typecheck && pnpm lint && pnpm build` (what `.github/workflows/pages.yml` runs), plus `node scripts/check-bundle.mjs` for the first-route budget; check behaviour by hand in the browser at ~390 px.

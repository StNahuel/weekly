# weekly

A private, Spanish-language (es-UY) recipe-book PWA for one person. Pick Desayuno, Almuerzo / Cena, Merienda or Jugo, swipe through random recipes (left: otra, right: ver la preparación), cook them step by step with grams per step for iChef, air fryer and hornalla, and build a shopping list from the meals you plan to cook. It runs entirely in the browser and keeps its data on the device in IndexedDB; there is no backend or account. The product spec is `CLAUDE.md`.

## Requirements

Node 22 and pnpm 10 (`packageManager` pins `pnpm@10.33.0`).

## Commands

```sh
pnpm install
pnpm dev          # Vite dev server
pnpm typecheck    # tsc -b --noEmit
pnpm lint         # ESLint flat config
pnpm build        # tsc -b && vite build → dist/
pnpm build:check  # build, then fail if the first-route JS exceeds 250 kB gzip (≈246 kB now)
pnpm preview      # serve dist/ locally over HTTP
pnpm icons        # re-render public/icons/*.png from public/logo.svg
```

There is no automated test suite by choice: the gate is typecheck + lint + build, and behaviour is checked by hand.

## Stack

Vite 8, React 19, TypeScript 6 (strict), Tailwind 4, react-router-dom 7 (`createHashRouter`), Dexie 4 + dexie-react-hooks, Zod 4, vite-plugin-pwa 2 (`autoUpdate`), Lucide icons.

## Layout

- `data/fixed-menu.json`: the current mains, seven fixed dishes with four interchangeable proteins.
- `data/modular-catalog.json`: two breakfasts, three snacks, fruit and the optional creatine, plus the archived plate builder.
- `data/recetario.json`: 17 soup + protein meals, 24 jugos, the ingredient catalog, and the previous 35 plates, 6 breakfasts and 10 snacks, now archived. Shipped unchanged.
- `data/ichef-variants.json`: "Con iChef" step plans for plates (same grams as the original, iChef in parallel with air fryer/hornalla), plus the recipes skipped with a reason. `scripts/validate-ichef-variants.py` checks it.
- `src/domain/recipes/`: `raw.schema.ts` (Zod for the fields the app reads), `normalize.ts` (devices, shop sections, instruction cleanup), `resolve.ts` (scaling, broth choice, optional ingredients, nutrition), `modular.schema.ts` / `normalizeModular.ts` / `modular.ts` (slots and selections, breakfasts, snacks, archived plates), `fixedMenu.schema.ts` / `normalizeFixedMenu.ts` / `plan.ts` (fixed mains and their cooking schedule), `cooking.ts` (step helpers), `random.ts`, `search.ts`, `shopping.ts`.
- `src/seed/`: parses and normalizes the JSON once. `src/db/`: Dexie schema and migrations, repo hooks, backup.
- `src/features/`: `elegir` (swipe card), `recetas` (list, detail, kitchen mode), `compras`, `ajustes`, `shared`.

## How it behaves

- **Soup meals** (`caldo_con_proteina`) embed a full iChef soup (base 3 portions, scalable 1–4) and six protein options. The detail and kitchen mode show the soup for the selected portions and then the chosen protein. Broth is either water + FONDO vegetal concentrate or ready bone broth + water, each weighed separately; the choice and the optional Thai edamame are remembered per soup.
- **Fixed mains** are a recipe id plus a selection (the protein and any custom `grams` per portion), which travels in the URL and is saved with the shopping entry. `modularLines` gives the one ingredient list: fixed ingredients + one protein. `plan.ts` distributes it over the tasks and estimates when each one starts, assuming a single air fryer basket.
- **Archived plates** from the earlier builder use the same selection with four slots and a cooking method, so saved lists still resolve.
- **Con iChef**: archived plates with a variant open on it by default; "Original" is one tap away. The detail shows a step plan where parallel steps are grouped, and kitchen mode tells you when to program the iChef and move on. "Solo la sopa" cooks just the soup of a soup meal (also from the Sopas filter and in Compras).
- **Steps** come from the JSON. The "Agregar: X g; …" prefix repeated in many instructions is removed because the grams are rendered (and scaled) from the step additions.
- **Shopping** sums grams per ingredient across meals; soup portions of the same soup are grouped into batches of up to 4.
- **Storage**: Dexie v3/v4 migrates older installs (keeps soup broth choices and the text-size setting; drops the planner data). The modular catalog and the fixed menu only added optional fields, so there is no v5. Backups are schema v4 JSON; v3 files import too, older ones are rejected with a message.

Data notes: `docs/ADAPTATIONS.md`.

## Instalar en iPhone

1. Cada push a `main` corre typecheck, lint y build y publica `dist/` en GitHub Pages (`.github/workflows/pages.yml`): `https://stnahuel.github.io/weekly/`.
2. En el iPhone, abrí la URL en Safari → Compartir → **Agregar a inicio**.
3. Abrí la app una vez con conexión: el service worker guarda todo para usarla sin internet.

Los datos se guardan en ese dispositivo. Usá Ajustes → Exportar respaldo antes de cambiar de teléfono o borrar datos de Safari.

## Verificar manualmente (equipos)

- **iChef**: las recetas son caseras, no programas oficiales. Confirmá velocidades, reversa, tapa, vaso medidor y canasta con el manual de tu modelo. El aviso de capacidad suma pesos, no volumen: la referencia es la marca MAX.
- **Air fryer**: los tiempos son puntos de partida; manda la temperatura interna (pollo 74 °C, pescado 63 °C). No sobrecargues la cesta.
- **FONDO**: concentrado vegetal y caldo de huesos listo son productos distintos y sin datos nutricionales en la app; sumá los valores del envase.
- **Pasta de curry**: puede tener cúrcuma; revisá la etiqueta.

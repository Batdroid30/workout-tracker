# Food catalogue seed

Seeds the shared food catalogue (`foods` + `food_servings`, rows with `created_by = null`)
from two public datasets. The seed is idempotent: foods upsert on `(source, source_ref)`
and each seeded food's servings are deleted and re-inserted.

## Sources

Put the raw downloads in `downloads/` (it holds a `*` `.gitignore`, so nothing in it is committed):

| Path | Source |
|---|---|
| `downloads/indb/INDB.xlsx` | Indian Nutrient Databank (INDB), sheet `Nutrient Data` |
| `downloads/usda/foundation/FoodData_Central_foundation_food_csv_*/` | USDA FoodData Central, Foundation Foods CSV |
| `downloads/usda/sr_legacy/FoodData_Central_sr_legacy_food_csv_*/` | USDA FoodData Central, SR Legacy CSV |

### Where they come from, and the licence status

| Dataset | Download | Version seeded | Licence |
|---|---|---|---|
| Indian Nutrient Databank (INDB) | GitHub `lindsayjaacks/Indian-Nutrient-Databank-INDB-` (`INDB.xlsx`) | 2024 release | The paper (*Current Developments in Nutrition*, 2024) states CC BY, but the repo has no LICENSE file. Confirmation requested from the authors; **pending**. |
| IFCT 2017 (ICMR-NIN) | Not downloaded directly: INDB's recipes are built on IFCT 2017 values | IFCT 2017 | © ICMR-National Institute of Nutrition, no formal licence. Permission requested from NIN; **pending**. Do not use the `ifct2017` npm package, which moved to AGPL in April 2025. |
| USDA FoodData Central | https://fdc.nal.usda.gov/download-datasets | Foundation Foods 2026-10-29, SR Legacy 2018-04 | Public domain (CC0) per USDA; **confirm on the FDC site before release**. |

The app credits all three wherever catalogue data is shown (the diary footer and the
Add food screen), with this exact line:

> Food data: Indian Nutrient Databank (INDB), ICMR-NIN IFCT 2017, USDA FoodData Central.

### INDB columns used

`INDB.xlsx` holds 1,014 cooked Indian **recipes** (not raw ingredients). Cells are read by
header name. Nutrients are per 100 g:

| Field | Column |
|---|---|
| code → `source_ref` | `food_code` (e.g. `ASC096`) |
| name | `food_name` |
| kcal | `energy_kcal` |
| protein | `protein_g` |
| carbohydrate | `carb_g` |
| fat | `fat_g` |
| fibre | `fibre_g` |
| serving unit | `servings_unit` (e.g. `chapati`, `bowl`, `tea cup`) |
| kcal per serving | `unit_serving_energy_kcal` |

INDB does not give a serving's weight, so one serving per recipe is derived:
`label = "1 " + servings_unit`, `grams = unit_serving_energy_kcal / energy_kcal × 100`,
rounded to 0.1 g. It is skipped when the unit is blank, `energy_kcal` is 0, or the result
falls outside 1–1000 g.

### USDA nutrients used

Per 100 g, from `food_nutrient.csv`: energy `1008` (kcal), falling back to `2048`
(Atwater specific) then `2047` (Atwater general) — many Foundation foods only have the
Atwater values. Protein `1003`, carbohydrate `1005` (by difference), fat `1004`,
fibre `1079` (optional). Carbohydrate by difference is computed from the other
components, so values between −1 and 0 g (lean meat, fish) are read as 0.

Servings come from `food_portion.csv` rows with `gram_weight > 0`, in `seq_num` order,
at most 3 per food. The label is amount + measure unit + modifier + portion description
(SR Legacy's `undetermined` unit is left out, e.g. `1 slice, medium`).

## Validation

Every row goes through a Zod schema (`transform.ts`). A row is skipped when kcal is
missing or above 900 per 100 g (impossible, so a parse error), or any macro is missing,
negative or non-numeric. Fibre may be null. Seeded rows get `is_verified = true`.

## USDA subset (`select-usda.ts` → `usda-subset.json`)

The subset is generated, never hand-edited. Regenerate after a new download with:

```bash
npx ts-node scripts/nutrition-seed/select-usda.ts
```

The rule:

1. Only finished foods: `data_type` `foundation_food` or `sr_legacy_food` (Foundation's
   `food.csv` also lists lab samples).
2. Category whitelist: Dairy and Egg Products, Fats and Oils, Poultry Products, Fruits and
   Fruit Juices, Vegetables and Vegetable Products, Nut and Seed Products, Finfish and
   Shellfish Products, Legumes and Legume Products, Cereal Grains and Pasta. Plus names
   starting `Cereals, oats` (filed under Breakfast Cereals).
3. Excluded when the name contains: baby, infant, toddler, fast food, restaurant, school
   lunch, USDA commodity, food distribution program, industrial, imitation, formulated,
   mechanically separated, or `with salt` (the `without salt` twin is kept); or when it
   contains a word of 3+ capital letters (SR Legacy writes brand names in capitals).
4. The food must pass the same validation as the seed (some Foundation foods have no energy).
5. Ordered Foundation first (newer analyses), then SR Legacy taken one per category in
   turn so long-named categories like poultry get a fair share. Inside each group, foods
   with fewer specific qualifiers come first; plain words such as `raw`, `cooked`,
   `boiled`, `without salt`, `mature seeds` don't count as qualifiers.
6. A name already taken (case and punctuation ignored) is dropped, so Foundation wins.
7. Capped at 800.

Current result: 800 foods (308 Foundation, 492 SR Legacy).

## Curated servings (`curated-servings.json`)

Keyed `indb:<food_code>`. For ~170 of the most common dishes (roti, rice, dals, sabzis,
idli, dosa, poha, upma, paratha, paneer dishes, chicken/egg/fish curries, raita, chai,
lassi …) it adds Hindi and regional `aliases` and, where useful, extra `servings`:
`1 katori` = 150 g (dal, sabzi, curry, rice), `1 roti` = 40 g, `1 cup` = 240 g (milk, chai).
They are merged after the derived serving; a label that already exists is not repeated.

## Running

`tsconfig.json` in this folder makes `ts-node` compile these scripts as CommonJS.

```bash
# Read and transform everything; prints counts and samples. Never contacts Supabase.
npx ts-node scripts/nutrition-seed/seed.ts --dry-run

# Upsert into the project in .env.local (needs SUPABASE_SERVICE_ROLE_KEY).
npx ts-node scripts/nutrition-seed/seed.ts
```

Tests: `npx vitest run scripts/nutrition-seed`.

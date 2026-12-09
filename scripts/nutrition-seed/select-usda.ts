/**
 * Picks the generic USDA foods to seed and writes their FDC ids to usda-subset.json.
 * Run after downloading the CSVs: npx ts-node scripts/nutrition-seed/select-usda.ts
 * The rule is explained in README.md; change it here, never by hand-editing the JSON.
 */
import { writeFileSync } from 'fs'
import { join } from 'path'
import { transformUsdaFood } from './transform'
import { findDatasetDir, loadCategoryNames, loadFoodRows, loadUsdaFoods, type UsdaDataset, type UsdaFoodRow } from './usda-files'

const USDA_ROOT = join(__dirname, 'downloads', 'usda')
const OUTPUT_PATH = join(__dirname, 'usda-subset.json')
const MAX_FOODS = 800

const CATEGORY_WHITELIST = new Set([
  'Dairy and Egg Products',
  'Fats and Oils',
  'Poultry Products',
  'Fruits and Fruit Juices',
  'Vegetables and Vegetable Products',
  'Nut and Seed Products',
  'Finfish and Shellfish Products',
  'Legumes and Legume Products',
  'Cereal Grains and Pasta',
])

// Generic foods that USDA files under a category we otherwise skip.
const ALWAYS_INCLUDE_PREFIXES = ['cereals, oats']

const EXCLUDED_KEYWORDS = [
  'baby', 'infant', 'toddler', 'fast food', 'restaurant', 'school lunch', 'usda commodity',
  'food distribution program', 'industrial', 'imitation', 'formulated', 'mechanically separated',
  // SR Legacy repeats many foods as "..., with salt"; the "without salt" twin is kept.
  'with salt',
]

// Brand names appear in capitals in SR Legacy (e.g. "KRAFT", "MORNINGSTAR FARMS").
const BRAND_LIKE_WORD = /\b[A-Z]{3,}\b/

interface Candidate extends UsdaFoodRow {
  category: string
}

function isGenericFood(candidate: Candidate): boolean {
  const name = candidate.description.toLowerCase()
  const isWhitelisted =
    CATEGORY_WHITELIST.has(candidate.category) || ALWAYS_INCLUDE_PREFIXES.some((prefix) => name.startsWith(prefix))
  if (!isWhitelisted) return false
  if (EXCLUDED_KEYWORDS.some((keyword) => name.includes(keyword))) return false
  return !BRAND_LIKE_WORD.test(candidate.description)
}

/** Generic foods whose nutrients pass the same validation the seed applies. */
function loadEligibleFoods(dataset: UsdaDataset): Candidate[] {
  const datasetDir = findDatasetDir(USDA_ROOT, dataset)
  const categories = loadCategoryNames(datasetDir)
  const generic = loadFoodRows(datasetDir, dataset)
    .map((row) => ({ ...row, category: categories.get(row.categoryId) ?? '' }))
    .filter(isGenericFood)
  const seedableIds = new Set(
    loadUsdaFoods(datasetDir, dataset, new Set(generic.map((food) => food.fdcId)))
      .filter((food) => transformUsdaFood(food, {}) !== null)
      .map((food) => food.fdcId)
  )
  return generic.filter((food) => seedableIds.has(food.fdcId))
}

function normaliseName(description: string): string {
  return description.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

// Plain preparation words that don't make a food any less generic; SR Legacy
// spells out "Lentils, mature seeds, cooked, boiled, without salt" for plain dal.
const PLAIN_QUALIFIERS = new Set([
  'raw', 'cooked', 'boiled', 'without salt', 'mature seeds', 'dry', 'fresh', 'meat only',
  'whole', 'plain', 'fluid', 'enriched', 'unenriched', 'regular', 'drained',
])

function specificQualifierCount(description: string): number {
  const segments = description.toLowerCase().split(',').map((segment) => segment.trim())
  return segments.filter((segment) => !PLAIN_QUALIFIERS.has(segment)).length
}

// Fewer specific qualifiers = a more generic food ("Lentils, raw" before
// "Lentils, sprouted, cooked, stir-fried"). Name order breaks ties.
function byGenerality(a: Candidate, b: Candidate): number {
  return (
    specificQualifierCount(a.description) - specificQualifierCount(b.description) ||
    a.description.localeCompare(b.description)
  )
}

/**
 * Interleaves categories (one food from each in turn, most generic first) so a
 * category with long names, like poultry, still gets its share before the cap.
 */
function interleaveByCategory(candidates: Candidate[]): Candidate[] {
  const byCategory = new Map<string, Candidate[]>()
  for (const candidate of [...candidates].sort(byGenerality)) {
    byCategory.set(candidate.category, [...(byCategory.get(candidate.category) ?? []), candidate])
  }
  const queues = [...byCategory.keys()].sort().map((category) => byCategory.get(category) ?? [])
  const interleaved: Candidate[] = []
  for (let round = 0; interleaved.length < candidates.length; round++) {
    for (const queue of queues) if (queue[round]) interleaved.push(queue[round])
  }
  return interleaved
}

/** Foundation first (newer analyses), then SR Legacy; a later duplicate name is dropped. */
function selectFoods(foundation: Candidate[], srLegacy: Candidate[]): Candidate[] {
  const ordered = [...[...foundation].sort(byGenerality), ...interleaveByCategory(srLegacy)]
  const seenNames = new Set<string>()
  const selected: Candidate[] = []
  for (const candidate of ordered) {
    const key = normaliseName(candidate.description)
    if (seenNames.has(key)) continue
    seenNames.add(key)
    selected.push(candidate)
  }
  return selected.slice(0, MAX_FOODS)
}

function logBreakdown(selected: Candidate[]): void {
  const counts = new Map<string, number>()
  for (const food of selected) {
    const key = `${food.dataset} / ${food.category}`
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  for (const [key, count] of [...counts].sort()) console.log(`  ${key}: ${count}`)
}

function main(): void {
  const foundation = loadEligibleFoods('foundation')
  const srLegacy = loadEligibleFoods('sr_legacy')
  const selected = selectFoods(foundation, srLegacy)
  const fdcIds = selected.map((food) => Number(food.fdcId)).sort((a, b) => a - b)
  writeFileSync(OUTPUT_PATH, `${JSON.stringify(fdcIds, null, 2)}\n`)
  console.log(`Eligible: foundation ${foundation.length}, sr_legacy ${srLegacy.length}`)
  console.log(`Selected ${selected.length} foods → ${OUTPUT_PATH}`)
  logBreakdown(selected)
}

main()

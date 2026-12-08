/**
 * Seeds the shared food catalogue (INDB recipes + a USDA subset) into foods and food_servings.
 *   npx ts-node scripts/nutrition-seed/seed.ts --dry-run   # read + transform only, no Supabase
 *   npx ts-node scripts/nutrition-seed/seed.ts             # upsert into the project in .env.local
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import * as dotenv from 'dotenv'
import { readFileSync } from 'fs'
import { join } from 'path'
import { z } from 'zod'
import { readIndbRows } from './indb-file'
import { CuratedServingsSchema, transformIndbRow, transformUsdaFood, type CuratedServings, type SeedFood } from './transform'
import { findDatasetDir, loadUsdaFoods, type UsdaDataset } from './usda-files'

const DOWNLOADS_DIR = join(__dirname, 'downloads')
const INDB_PATH = join(DOWNLOADS_DIR, 'indb', 'INDB.xlsx')
const USDA_ROOT = join(DOWNLOADS_DIR, 'usda')
const UPSERT_BATCH_SIZE = 500
// Keeps `food_id=in.(...)` filters well under URL length limits.
const DELETE_CHUNK_SIZE = 100
const SAMPLE_REFS = ['indb:ASC096', 'indb:ASC155', 'indb:BFP044', 'indb:ASC001']

interface SourceResult {
  source: SeedFood['source']
  foods: SeedFood[]
  skipped: number
}

function readJson(fileName: string): unknown {
  return JSON.parse(readFileSync(join(__dirname, fileName), 'utf8'))
}

/** Drops failed transforms and repeated source_refs (a batch upsert can't touch a row twice). */
function collectFoods(source: SeedFood['source'], candidates: (SeedFood | null)[]): SourceResult {
  const seenRefs = new Set<string>()
  const foods: SeedFood[] = []
  for (const food of candidates) {
    if (!food || seenRefs.has(food.source_ref)) continue
    seenRefs.add(food.source_ref)
    foods.push(food)
  }
  return { source, foods, skipped: candidates.length - foods.length }
}

async function transformIndb(curated: CuratedServings): Promise<SourceResult> {
  const rows = await readIndbRows(INDB_PATH)
  return collectFoods('indb', rows.map((row) => transformIndbRow(row, curated)))
}

function transformUsda(curated: CuratedServings): SourceResult {
  const fdcIds = new Set(z.array(z.number().int().positive()).parse(readJson('usda-subset.json')).map(String))
  const datasets: UsdaDataset[] = ['foundation', 'sr_legacy']
  const inputs = datasets.flatMap((dataset) => loadUsdaFoods(findDatasetDir(USDA_ROOT, dataset), dataset, fdcIds))
  const result = collectFoods('usda', inputs.map((input) => transformUsdaFood(input, curated)))
  // An id in the subset that no dataset contains is also a skip.
  return { ...result, skipped: result.skipped + fdcIds.size - inputs.length }
}

function countServings(foods: SeedFood[]): number {
  return foods.reduce((total, food) => total + food.servings.length, 0)
}

function printSummary(results: SourceResult[]): void {
  for (const { source, foods, skipped } of results) {
    console.log(`${source}: kept ${foods.length}, skipped ${skipped}, servings ${countServings(foods)}`)
  }
  const allFoods = results.flatMap((result) => result.foods)
  console.log(`Total: ${allFoods.length} foods, ${countServings(allFoods)} servings`)
}

function printSamples(foods: SeedFood[]): void {
  const byKey = new Map(foods.map((food) => [`${food.source}:${food.source_ref}`, food]))
  const firstUsda = foods.find((food) => food.source === 'usda')
  const samples = [...SAMPLE_REFS.map((key) => byKey.get(key)), firstUsda]
  console.log('Samples:')
  for (const food of samples) if (food) console.log(JSON.stringify(food))
}

// ── Supabase ─────────────────────────────────────────────────────────────────

function createServiceClient(): SupabaseClient {
  dotenv.config({ path: join(__dirname, '../../.env.local') })
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) {
    throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local')
  }
  return createClient(url, serviceKey)
}

function chunk<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = []
  for (let start = 0; start < items.length; start += size) chunks.push(items.slice(start, start + size))
  return chunks
}

const UpsertedFoodSchema = z.array(z.object({ id: z.string().uuid(), source: z.string(), source_ref: z.string() }))

async function upsertFoods(supabase: SupabaseClient, foods: SeedFood[]): Promise<Map<string, string>> {
  const rows = foods.map(({ servings: _servings, ...food }) => ({ ...food, is_verified: true }))
  const { data, error } = await supabase
    .from('foods')
    .upsert(rows, { onConflict: 'source,source_ref' })
    .select('id, source, source_ref')
  if (error) throw new Error(`Failed to upsert foods: ${error.message}`)
  const upserted = UpsertedFoodSchema.parse(data)
  return new Map(upserted.map((row) => [`${row.source}:${row.source_ref}`, row.id]))
}

async function deleteServings(supabase: SupabaseClient, foodIds: string[]): Promise<void> {
  for (const ids of chunk(foodIds, DELETE_CHUNK_SIZE)) {
    const { error } = await supabase.from('food_servings').delete().in('food_id', ids)
    if (error) throw new Error(`Failed to clear food_servings: ${error.message}`)
  }
}

/** Replaces the batch's servings: delete the old rows, insert the current ones. */
async function replaceServings(supabase: SupabaseClient, foods: SeedFood[], idByKey: Map<string, string>): Promise<number> {
  const servingRows = foods.flatMap((food) => {
    const foodId = idByKey.get(`${food.source}:${food.source_ref}`)
    if (!foodId) throw new Error(`Upsert returned no id for ${food.source}:${food.source_ref}`)
    return food.servings.map((serving) => ({ food_id: foodId, label: serving.label, grams: serving.grams }))
  })
  await deleteServings(supabase, [...idByKey.values()])
  if (servingRows.length === 0) return 0
  const { error } = await supabase.from('food_servings').insert(servingRows)
  if (error) throw new Error(`Failed to insert food_servings: ${error.message}`)
  return servingRows.length
}

async function seedFoods(foods: SeedFood[]): Promise<number> {
  const supabase = createServiceClient()
  let servingCount = 0
  for (const batch of chunk(foods, UPSERT_BATCH_SIZE)) {
    const idByKey = await upsertFoods(supabase, batch)
    servingCount += await replaceServings(supabase, batch, idByKey)
    console.log(`  upserted ${idByKey.size} foods`)
  }
  return servingCount
}

async function main(): Promise<void> {
  const isDryRun = process.argv.includes('--dry-run')
  const curated = CuratedServingsSchema.parse(readJson('curated-servings.json'))
  const results = [await transformIndb(curated), transformUsda(curated)]
  const foods = results.flatMap((result) => result.foods)
  const skipped = results.reduce((total, result) => total + result.skipped, 0)
  printSummary(results)

  if (isDryRun) {
    printSamples(foods)
    console.log('Dry run: Supabase was not contacted.')
    return
  }
  const servingCount = await seedFoods(foods)
  console.log(`Seeded ${foods.length} foods, ${servingCount} servings, skipped ${skipped}`)
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})

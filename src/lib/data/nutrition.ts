import { cache } from 'react'
import { z } from 'zod'
import { getSupabaseServer } from '@/lib/supabase/server'
import { DatabaseError, ValidationError } from '@/lib/errors'
import { DUPLICATE_BARCODE_MESSAGE } from '@/lib/nutrition/barcode'
import { macrosForGrams, sumMacros } from '@/lib/nutrition/macros'
import { shiftDate } from '@/lib/nutrition/dates'
import type { DayTotal } from '@/lib/nutrition/history'
import type {
  AddEntryInput,
  CreateFoodInput,
  QuickAddInput,
  SavedMealInput,
  UpdateEntryInput,
} from '@/lib/nutrition/schemas'
import { MEALS, type CreatedFood, type Food, type FoodLogEntry, type Meal, type SavedMeal } from '@/types/nutrition'

// ── Row schemas ──────────────────────────────────────────────────────────────

// Postgres numeric can reach us as a string, so every numeric column is coerced.
const NumericSchema = z.union([z.number(), z.string().min(1).transform(Number)]).refine(Number.isFinite)

const FoodServingRowSchema = z.object({
  id: z.string(),
  label: z.string(),
  grams: NumericSchema,
})

const FoodRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  aliases: z.array(z.string()),
  source: z.enum(['indb', 'usda', 'user', 'off']),
  is_verified: z.boolean(),
  created_by: z.string().nullable(),
  kcal: NumericSchema,
  protein_g: NumericSchema,
  carbs_g: NumericSchema,
  fat_g: NumericSchema,
  fiber_g: NumericSchema.nullable(),
  food_servings: z.array(FoodServingRowSchema).default([]),
})

const EntryRowSchema = z.object({
  id: z.string(),
  logged_on: z.string(),
  meal: z.enum(MEALS),
  food_id: z.string().nullable(),
  name: z.string(),
  serving_label: z.string().nullable(),
  quantity: NumericSchema,
  grams: NumericSchema.nullable(),
  kcal: NumericSchema,
  protein_g: NumericSchema,
  carbs_g: NumericSchema,
  fat_g: NumericSchema,
})

const SavedMealRowSchema = z.object({
  id: z.string(),
  name: z.string(),
  saved_meal_items: z.array(z.object({
    id: z.string(),
    serving_label: z.string().nullable(),
    quantity: NumericSchema,
    grams: NumericSchema,
    position: z.number(),
    food: z.unknown().nullable(),
  })),
})

function parseRow<Schema extends z.ZodType>(schema: Schema, row: unknown, label: string): z.output<Schema> {
  const result = schema.safeParse(row)
  if (!result.success) throw new DatabaseError(`Unexpected ${label} row shape`, result.error)
  return result.data
}

// ── Row → domain mappers ─────────────────────────────────────────────────────

export function toFood(row: unknown): Food {
  const { food_servings, ...food } = parseRow(FoodRowSchema, row, 'food')
  return { ...food, servings: food_servings }
}

export function toEntry(row: unknown): FoodLogEntry {
  return parseRow(EntryRowSchema, row, 'food log entry')
}

// ── Column lists ─────────────────────────────────────────────────────────────

const FOOD_COLUMNS = 'id, name, aliases, source, is_verified, created_by, kcal, protein_g, carbs_g, fat_g, fiber_g'
const FOOD_WITH_SERVINGS = 'id, name, aliases, source, is_verified, created_by, kcal, protein_g, carbs_g, fat_g, fiber_g, food_servings(id, label, grams)'
const ENTRY_COLUMNS = 'id, logged_on, meal, food_id, name, serving_label, quantity, grams, kcal, protein_g, carbs_g, fat_g'

const MIN_SEARCH_LENGTH = 2
const SEARCH_LIMIT = 20
const RECENT_LIMIT = 20
const MY_FOODS_LIMIT = 200
const MAX_RANGE_DAYS = 400
// Supabase caps a response at 1,000 rows (max_rows) without saying so, which would drop whole entries.
const DAY_TOTALS_ROW_LIMIT = 1000

// ── Servings ─────────────────────────────────────────────────────────────────

// search_foods and recent_foods return no servings, so one extra query covers all ids.
async function fetchServingsByFood(foodIds: string[]): Promise<Map<string, unknown[]>> {
  const byFood = new Map<string, unknown[]>()
  if (foodIds.length === 0) return byFood
  const supabase = await getSupabaseServer()
  const { data, error } = await supabase
    .from('food_servings')
    .select('id, food_id, label, grams')
    .in('food_id', foodIds)
  if (error) throw new DatabaseError('Failed to fetch food servings', error)
  for (const serving of data ?? []) {
    byFood.set(serving.food_id, [...(byFood.get(serving.food_id) ?? []), serving])
  }
  return byFood
}

async function toFoodsWithServings(rows: { id: string }[]): Promise<Food[]> {
  const servingsByFood = await fetchServingsByFood(rows.map(row => row.id))
  return rows.map(row => toFood({ ...row, food_servings: servingsByFood.get(row.id) ?? [] }))
}

// ── Diary reads ──────────────────────────────────────────────────────────────

export const getDiaryDay = cache(async (userId: string, date: string): Promise<FoodLogEntry[]> => {
  const supabase = await getSupabaseServer()
  const { data, error } = await supabase
    .from('food_log_entries')
    .select(ENTRY_COLUMNS)
    .eq('user_id', userId)
    .eq('logged_on', date)
    .order('created_at', { ascending: true })
  if (error) throw new DatabaseError('Failed to fetch diary day', error)
  return (data ?? []).map(toEntry)
})

function listDates(fromDate: string, toDate: string): string[] {
  const dates: string[] = []
  for (let date = fromDate; date <= toDate && dates.length < MAX_RANGE_DAYS; date = shiftDate(date, 1)) {
    dates.push(date)
  }
  return dates
}

export const getDayTotals = cache(async (
  userId: string,
  fromDate: string,
  toDate: string,
): Promise<DayTotal[]> => {
  const supabase = await getSupabaseServer()
  const { data, error } = await supabase
    .from('food_log_entries')
    .select('logged_on, kcal, protein_g, carbs_g, fat_g')
    .eq('user_id', userId)
    .gte('logged_on', fromDate)
    .lte('logged_on', toDate)
    .limit(DAY_TOTALS_ROW_LIMIT)
  if (error) throw new DatabaseError('Failed to fetch day totals', error)
  // A full page may be cut short, and partial totals would be wrong, so fail loudly instead.
  if ((data ?? []).length >= DAY_TOTALS_ROW_LIMIT) {
    throw new DatabaseError(`Too many entries to total between ${fromDate} and ${toDate}`)
  }

  const rows = (data ?? []).map(row => parseRow(EntryRowSchema.pick({
    logged_on: true, kcal: true, protein_g: true, carbs_g: true, fat_g: true,
  }), row, 'day total'))
  return listDates(fromDate, toDate).map(date => {
    const dayRows = rows.filter(row => row.logged_on === date)
    const { kcal, protein_g } = sumMacros(dayRows)
    return { date, entryCount: dayRows.length, kcal, protein_g }
  })
})

// History uses this to know when there is nothing older left to page to.
export const getFirstLoggedDate = cache(async (userId: string): Promise<string | null> => {
  const supabase = await getSupabaseServer()
  const { data, error } = await supabase
    .from('food_log_entries')
    .select('logged_on')
    .eq('user_id', userId)
    .order('logged_on', { ascending: true })
    .limit(1)
  if (error) throw new DatabaseError('Failed to fetch first logged date', error)
  const [first] = data ?? []
  return first ? parseRow(EntryRowSchema.pick({ logged_on: true }), first, 'first logged date').logged_on : null
})

// ── Food reads ───────────────────────────────────────────────────────────────

export const searchFoods = cache(async (userId: string, query: string): Promise<Food[]> => {
  const trimmed = query.trim()
  if (trimmed.length < MIN_SEARCH_LENGTH) return []
  const supabase = await getSupabaseServer()
  const { data, error } = await supabase.rpc('search_foods', { p_query: trimmed, p_limit: SEARCH_LIMIT })
  if (error) throw new DatabaseError(`Failed to search foods for user ${userId}`, error)
  return toFoodsWithServings(data ?? [])
})

export interface RecentFood {
  food: Food
  serving_label: string | null
  quantity: number
}

export const getRecentFoods = cache(async (userId: string): Promise<RecentFood[]> => {
  const supabase = await getSupabaseServer()
  const { data, error } = await supabase.rpc('recent_foods', { p_limit: RECENT_LIMIT })
  if (error) throw new DatabaseError(`Failed to fetch recent foods for user ${userId}`, error)
  const rows = data ?? []
  const foods = await toFoodsWithServings(rows)
  return rows.map((row, index) => ({
    food: foods[index],
    serving_label: row.serving_label,
    quantity: Number(row.quantity),
  }))
})

export const getMyFoods = cache(async (userId: string): Promise<Food[]> => {
  const supabase = await getSupabaseServer()
  const { data, error } = await supabase
    .from('foods')
    .select(FOOD_WITH_SERVINGS)
    .eq('created_by', userId)
    .order('name', { ascending: true })
    .limit(MY_FOODS_LIMIT)
  if (error) throw new DatabaseError('Failed to fetch your foods', error)
  return (data ?? []).map(toFood)
})

export const getFood = cache(async (userId: string, id: string): Promise<Food | null> => {
  const supabase = await getSupabaseServer()
  const { data, error } = await supabase
    .from('foods')
    .select(FOOD_WITH_SERVINGS)
    .eq('id', id)
    .or(`created_by.is.null,created_by.eq.${userId}`)
    .maybeSingle()
  if (error) throw new DatabaseError('Failed to fetch food', error)
  return data ? toFood(data) : null
})

// ── Saved meal reads ─────────────────────────────────────────────────────────

const SAVED_MEAL_COLUMNS = `id, name, saved_meal_items(id, serving_label, quantity, grams, position, food:foods(${FOOD_WITH_SERVINGS}))`

function toSavedMeal(row: unknown): SavedMeal {
  const { id, name, saved_meal_items } = parseRow(SavedMealRowSchema, row, 'saved meal')
  const items = saved_meal_items
    .flatMap(({ food, ...item }) => (food ? [{ ...item, food: toFood(food) }] : []))
    .sort((a, b) => a.position - b.position)
  return { id, name, items }
}

export const getSavedMeals = cache(async (userId: string): Promise<SavedMeal[]> => {
  const supabase = await getSupabaseServer()
  const { data, error } = await supabase
    .from('saved_meals')
    .select(SAVED_MEAL_COLUMNS)
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
  if (error) throw new DatabaseError('Failed to fetch saved meals', error)
  return (data ?? []).map(toSavedMeal)
})

export const getSavedMeal = cache(async (userId: string, id: string): Promise<SavedMeal | null> => {
  const supabase = await getSupabaseServer()
  const { data, error } = await supabase
    .from('saved_meals')
    .select(SAVED_MEAL_COLUMNS)
    .eq('user_id', userId)
    .eq('id', id)
    .maybeSingle()
  if (error) throw new DatabaseError('Failed to fetch saved meal', error)
  return data ? toSavedMeal(data) : null
})

// ── Diary writes ─────────────────────────────────────────────────────────────

export async function addEntry(userId: string, input: AddEntryInput & { food: Food }): Promise<void> {
  const { food, ...entry } = input
  const supabase = await getSupabaseServer()
  const { error } = await supabase.from('food_log_entries').insert({
    ...entry,
    ...macrosForGrams(food, entry.grams),
    user_id: userId,
    name: food.name,
  })
  if (error) throw new DatabaseError('Failed to add diary entry', error)
}

export async function quickAdd(userId: string, input: QuickAddInput): Promise<void> {
  const supabase = await getSupabaseServer()
  const { error } = await supabase
    .from('food_log_entries')
    .insert({ ...input, user_id: userId, quantity: 1 })
  if (error) throw new DatabaseError('Failed to quick add diary entry', error)
}

async function fetchEntryForUpdate(userId: string, id: string): Promise<FoodLogEntry> {
  const supabase = await getSupabaseServer()
  const { data, error } = await supabase
    .from('food_log_entries')
    .select(ENTRY_COLUMNS)
    .eq('user_id', userId)
    .eq('id', id)
    .maybeSingle()
  if (error) throw new DatabaseError('Failed to fetch diary entry', error)
  if (!data) throw new DatabaseError('Diary entry not found')
  return toEntry(data)
}

// Quick-add entries have no food to recompute from, so the snapshot is scaled instead.
async function recomputeSnapshot(userId: string, entry: FoodLogEntry, input: UpdateEntryInput) {
  const food = entry.food_id ? await getFood(userId, entry.food_id) : null
  if (food) return macrosForGrams(food, input.grams)
  const scale = input.quantity / entry.quantity
  return {
    kcal: Math.round(entry.kcal * scale),
    protein_g: Math.round(entry.protein_g * scale * 10) / 10,
    carbs_g: Math.round(entry.carbs_g * scale * 10) / 10,
    fat_g: Math.round(entry.fat_g * scale * 10) / 10,
  }
}

// A food-less entry keeps its weight scaled to the new quantity, so a weighed entry
// whose food was later deleted still reads "150 g". Quick adds have no weight to keep.
export function updatedGrams(entry: FoodLogEntry, input: UpdateEntryInput): number | null {
  if (entry.food_id) return input.grams
  if (entry.grams === null) return null
  return Math.round(((entry.grams * input.quantity) / entry.quantity) * 10) / 10
}

export async function updateEntry(userId: string, input: UpdateEntryInput): Promise<void> {
  const entry = await fetchEntryForUpdate(userId, input.id)
  const snapshot = await recomputeSnapshot(userId, entry, input)
  const supabase = await getSupabaseServer()
  const { error } = await supabase
    .from('food_log_entries')
    .update({
      serving_label: input.serving_label,
      quantity: input.quantity,
      grams: updatedGrams(entry, input),
      ...snapshot,
    })
    .eq('user_id', userId)
    .eq('id', input.id)
  if (error) throw new DatabaseError('Failed to update diary entry', error)
}

export async function deleteEntry(userId: string, id: string): Promise<void> {
  const supabase = await getSupabaseServer()
  const { error } = await supabase.from('food_log_entries').delete().eq('user_id', userId).eq('id', id)
  if (error) throw new DatabaseError('Failed to delete diary entry', error)
}

export async function logSavedMeal(
  userId: string,
  { savedMealId, date, meal }: { savedMealId: string; date: string; meal: Meal },
): Promise<number> {
  const supabase = await getSupabaseServer()
  const { data, error } = await supabase.rpc('log_saved_meal', {
    p_saved_meal_id: savedMealId,
    p_logged_on: date,
    p_meal: meal,
  })
  if (error) throw new DatabaseError(`Failed to log saved meal for user ${userId}`, error)
  return data ?? 0
}

export async function copyMeal(
  userId: string,
  { from, to, meal }: { from: string; to: string; meal: Meal },
): Promise<number> {
  const supabase = await getSupabaseServer()
  const { data, error } = await supabase.rpc('copy_meal', { p_from: from, p_to: to, p_meal: meal })
  if (error) throw new DatabaseError(`Failed to copy meal for user ${userId}`, error)
  return data ?? 0
}

// ── Food writes ──────────────────────────────────────────────────────────────

// Foods are stored per 100 g; a per-serving label is rescaled to that basis.
function per100gMacros(input: CreateFoodInput) {
  const { kcal, protein_g, carbs_g, fat_g } = input
  if (input.basis === 'per100g' || !input.serving_grams) return { kcal, protein_g, carbs_g, fat_g }
  return macrosForGrams({ kcal, protein_g, carbs_g, fat_g }, 10000 / input.serving_grams)
}

const UNIQUE_VIOLATION = '23505'

export async function getFoodByBarcode(userId: string, barcode: string): Promise<Food | null> {
  const supabase = await getSupabaseServer()
  const { data, error } = await supabase
    .from('foods')
    .select(FOOD_WITH_SERVINGS)
    .eq('created_by', userId)
    .eq('barcode', barcode)
    .maybeSingle()
  if (error) throw new DatabaseError('Failed to look up food by barcode', error)
  return data ? toFood(data) : null
}

// A barcode the lifter already saved (a double tap, or a scan in another tab) opens that food instead.
async function existingBarcodeFood(userId: string, barcode: string): Promise<CreatedFood> {
  const existing = await getFoodByBarcode(userId, barcode)
  if (!existing) throw new ValidationError(DUPLICATE_BARCODE_MESSAGE)
  return { food: existing, alreadySaved: true }
}

// Scanned foods keep their barcode only in `barcode`: `source_ref` is unique across all users.
export async function createFood(userId: string, input: CreateFoodInput): Promise<CreatedFood> {
  const supabase = await getSupabaseServer()
  const { data, error } = await supabase
    .from('foods')
    .insert({
      ...per100gMacros(input),
      name: input.name,
      source: input.source,
      barcode: input.barcode ?? null,
      created_by: userId,
    })
    .select(FOOD_COLUMNS)
    .single()
  if (error?.code === UNIQUE_VIOLATION && input.barcode) return existingBarcodeFood(userId, input.barcode)
  if (error) throw new DatabaseError('Failed to create food', error)

  const servings = []
  if (input.serving_label && input.serving_grams) {
    const { data: serving, error: servingError } = await supabase
      .from('food_servings')
      .insert({ food_id: data.id, label: input.serving_label, grams: input.serving_grams })
      .select('id, label, grams')
      .single()
    if (servingError) throw new DatabaseError('Failed to create food serving', servingError)
    servings.push(serving)
  }
  return { food: toFood({ ...data, food_servings: servings }), alreadySaved: false }
}

// ── Saved meal writes ────────────────────────────────────────────────────────

async function upsertSavedMealRow(userId: string, name: string, id?: string): Promise<string> {
  const supabase = await getSupabaseServer()
  if (!id) {
    const { data, error } = await supabase
      .from('saved_meals')
      .insert({ user_id: userId, name })
      .select('id')
      .single()
    if (error) throw new DatabaseError('Failed to create saved meal', error)
    return data.id
  }
  const { data, error } = await supabase
    .from('saved_meals')
    .update({ name })
    .eq('user_id', userId)
    .eq('id', id)
    .select('id')
    .maybeSingle()
  if (error) throw new DatabaseError('Failed to rename saved meal', error)
  if (!data) throw new DatabaseError('Saved meal not found')
  return data.id
}

// Inserts the new items before removing the old ones, so a rejected insert (for example RLS
// refusing a food the lifter cannot see) leaves an existing meal exactly as it was.
async function insertMealItems(mealId: string, items: SavedMealInput['items']): Promise<string[]> {
  const supabase = await getSupabaseServer()
  const { data, error } = await supabase
    .from('saved_meal_items')
    .insert(items.map((item, position) => ({ ...item, saved_meal_id: mealId, position })))
    .select('id')
  if (error) throw new DatabaseError('Failed to save meal items', error)
  return (data ?? []).map(row => row.id)
}

async function deleteOtherMealItems(mealId: string, keepIds: string[]): Promise<void> {
  const supabase = await getSupabaseServer()
  const { error } = await supabase
    .from('saved_meal_items')
    .delete()
    .eq('saved_meal_id', mealId)
    .not('id', 'in', `(${keepIds.join(',')})`)
  if (error) throw new DatabaseError('Failed to remove replaced saved meal items', error)
}

// A meal created by this call is removed again if its items are rejected, so no empty meal remains.
async function discardNewMeal(userId: string, mealId: string): Promise<void> {
  const supabase = await getSupabaseServer()
  const { error } = await supabase.from('saved_meals').delete().eq('user_id', userId).eq('id', mealId)
  if (error) throw new DatabaseError('Failed to clean up an unsaved meal', error)
}

export async function saveMeal(userId: string, input: SavedMealInput, id?: string): Promise<string> {
  const mealId = await upsertSavedMealRow(userId, input.name, id)
  let newItemIds: string[]
  try {
    newItemIds = await insertMealItems(mealId, input.items)
  } catch (error) {
    if (!id) await discardNewMeal(userId, mealId)
    throw error
  }
  await deleteOtherMealItems(mealId, newItemIds)
  return mealId
}

// Saved meal items using the food go with it (cascade); diary entries keep their snapshot
// and lose only the link (set null), so past days read the same.
export async function deleteFood(userId: string, id: string): Promise<void> {
  const supabase = await getSupabaseServer()
  const { error } = await supabase.from('foods').delete().eq('created_by', userId).eq('id', id)
  if (error) throw new DatabaseError('Failed to delete food', error)
}

export async function deleteSavedMeal(userId: string, id: string): Promise<void> {
  const supabase = await getSupabaseServer()
  const { error } = await supabase.from('saved_meals').delete().eq('user_id', userId).eq('id', id)
  if (error) throw new DatabaseError('Failed to delete saved meal', error)
}

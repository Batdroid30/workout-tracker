'use server'

import { revalidatePath } from 'next/cache'
import { z, ZodError } from 'zod'
import { requireAuth } from '@/lib/auth'
import { getLifterToday } from '@/lib/time-zone'
import { isAfterDate } from '@/lib/nutrition/dates'
import type { ActionResult } from '@/lib/nutrition/action-result'
import {
  AddEntrySchema,
  CreateFoodSchema,
  DateSchema,
  MealSchema,
  QuickAddSchema,
  SavedMealSchema,
  TargetOverridesSchema,
  UpdateEntrySchema,
} from '@/lib/nutrition/schemas'
import {
  addEntry,
  copyMeal,
  createFood,
  deleteEntry,
  deleteFood,
  deleteSavedMeal,
  getFood,
  getFoodByBarcode,
  logSavedMeal,
  quickAdd,
  saveMeal,
  searchFoods,
  updateEntry,
} from '@/lib/data/nutrition'
import { updateProfile } from '@/lib/data/profile'
import { OffLookupError, ValidationError } from '@/lib/errors'
import { BarcodeSchema, type BarcodeLookup } from '@/lib/nutrition/barcode'
import { fetchOffProduct } from '@/lib/nutrition/open-food-facts'
import type { CreatedFood, Food } from '@/types/nutrition'

const FUTURE_DAY_MESSAGE = "Can't log food for a future day."
const FOOD_GONE_MESSAGE = 'That food is no longer available.'
const GENERIC_FAILURE_MESSAGE = "Couldn't save that. Try again."
const LOOKUP_FAILURE_MESSAGE = "Couldn't look that up. Try again or type the values."
const EMPTY_MEAL_MESSAGE = 'That meal has no foods to log.'
const NOTHING_TO_COPY_MESSAGE = 'Nothing to copy from that day.'

function toFailure(actionName: string, error: unknown): ActionResult<never> {
  if (error instanceof ValidationError) return { success: false, error: error.message }
  if (error instanceof OffLookupError) {
    console.error(`${actionName} failed:`, error)
    return { success: false, error: LOOKUP_FAILURE_MESSAGE }
  }
  if (error instanceof ZodError) {
    return { success: false, error: error.issues[0]?.message ?? 'Check the values and try again.' }
  }
  console.error(`${actionName} failed:`, error)
  return { success: false, error: GENERIC_FAILURE_MESSAGE }
}

// requireAuth sits outside the try: an expired session must redirect to login, not toast.
async function runAuthed<T>(
  actionName: string,
  work: (userId: string) => Promise<T>,
): Promise<ActionResult<T>> {
  const { userId } = await requireAuth()
  try {
    return { success: true, data: await work(userId) }
  } catch (error: unknown) {
    return toFailure(actionName, error)
  }
}

async function assertNotFuture(date: string): Promise<void> {
  if (isAfterDate(date, await getLifterToday())) throw new ValidationError(FUTURE_DAY_MESSAGE)
}

function revalidateDiary(): void {
  revalidatePath('/nutrition', 'layout')
  revalidatePath('/dashboard')
}

export async function addEntryAction(input: unknown): Promise<ActionResult> {
  return runAuthed('addEntryAction', async (userId) => {
    const entry = AddEntrySchema.parse(input)
    await assertNotFuture(entry.logged_on)
    const food = await getFood(userId, entry.food_id)
    if (!food) throw new ValidationError(FOOD_GONE_MESSAGE)
    await addEntry(userId, { ...entry, food })
    revalidateDiary()
  })
}

export async function updateEntryAction(input: unknown): Promise<ActionResult> {
  return runAuthed('updateEntryAction', async (userId) => {
    await updateEntry(userId, UpdateEntrySchema.parse(input))
    revalidateDiary()
  })
}

export async function deleteEntryAction(id: unknown): Promise<ActionResult> {
  return runAuthed('deleteEntryAction', async (userId) => {
    await deleteEntry(userId, z.string().uuid().parse(id))
    revalidateDiary()
  })
}

export async function quickAddAction(input: unknown): Promise<ActionResult> {
  return runAuthed('quickAddAction', async (userId) => {
    const entry = QuickAddSchema.parse(input)
    await assertNotFuture(entry.logged_on)
    await quickAdd(userId, entry)
    revalidateDiary()
  })
}

export async function createFoodAction(input: unknown): Promise<ActionResult<CreatedFood>> {
  return runAuthed('createFoodAction', async (userId) => {
    const created = await createFood(userId, CreateFoodSchema.parse(input))
    revalidateDiary()
    return created
  })
}

// The lifter's own foods come first, so a product scanned before never calls Open Food Facts again.
// Reads only: nothing is saved until the lifter reviews the values.
export async function lookupBarcodeAction(code: unknown): Promise<ActionResult<BarcodeLookup>> {
  return runAuthed('lookupBarcodeAction', async (userId): Promise<BarcodeLookup> => {
    const barcode = BarcodeSchema.parse(code)
    const food = await getFoodByBarcode(userId, barcode)
    if (food) return { kind: 'own', food }
    const result = await fetchOffProduct(barcode)
    if (result.kind === 'found') return { kind: 'off', barcode, draft: result.draft }
    return result.name ? { kind: 'notFound', barcode, name: result.name } : { kind: 'notFound', barcode }
  })
}

export async function deleteFoodAction(id: unknown): Promise<ActionResult> {
  return runAuthed('deleteFoodAction', async (userId) => {
    await deleteFood(userId, z.string().uuid().parse(id))
    revalidateDiary()
  })
}

export async function saveMealAction(input: unknown, id?: unknown): Promise<ActionResult<string>> {
  return runAuthed('saveMealAction', async (userId) => {
    const savedMealId = await saveMeal(
      userId,
      SavedMealSchema.parse(input),
      z.string().uuid().optional().parse(id),
    )
    revalidateDiary()
    return savedMealId
  })
}

export async function deleteSavedMealAction(id: unknown): Promise<ActionResult> {
  return runAuthed('deleteSavedMealAction', async (userId) => {
    await deleteSavedMeal(userId, z.string().uuid().parse(id))
    revalidateDiary()
  })
}

const LogSavedMealSchema = z.object({
  savedMealId: z.string().uuid(),
  date: DateSchema,
  meal: MealSchema,
})

export async function logSavedMealAction(input: unknown): Promise<ActionResult> {
  return runAuthed('logSavedMealAction', async (userId) => {
    const params = LogSavedMealSchema.parse(input)
    await assertNotFuture(params.date)
    // 0 rows means the meal is gone or all its foods were removed; say so instead of a silent no-op.
    if ((await logSavedMeal(userId, params)) === 0) throw new ValidationError(EMPTY_MEAL_MESSAGE)
    revalidateDiary()
  })
}

const CopyMealSchema = z.object({ from: DateSchema, to: DateSchema, meal: MealSchema })

export async function copyMealAction(input: unknown): Promise<ActionResult> {
  return runAuthed('copyMealAction', async (userId) => {
    const params = CopyMealSchema.parse(input)
    await assertNotFuture(params.to)
    if ((await copyMeal(userId, params)) === 0) throw new ValidationError(NOTHING_TO_COPY_MESSAGE)
    revalidateDiary()
  })
}

export async function searchFoodsAction(query: unknown): Promise<ActionResult<Food[]>> {
  return runAuthed('searchFoodsAction', (userId) => searchFoods(userId, z.string().max(80).parse(query)))
}

export async function saveTargetOverridesAction(input: unknown): Promise<ActionResult> {
  return runAuthed('saveTargetOverridesAction', async (userId) => {
    await updateProfile(userId, TargetOverridesSchema.parse(input))
    revalidateDiary()
    revalidatePath('/progress')
    revalidatePath('/account')
  })
}

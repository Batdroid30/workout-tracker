import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/auth', () => ({ requireAuth: vi.fn() }))
vi.mock('@/lib/time-zone', () => ({ getLifterToday: vi.fn() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/data/profile', () => ({ updateProfile: vi.fn() }))
vi.mock('@/lib/nutrition/open-food-facts', () => ({ fetchOffProduct: vi.fn() }))
vi.mock('@/lib/data/nutrition', () => ({
  addEntry: vi.fn(),
  quickAdd: vi.fn(),
  updateEntry: vi.fn(),
  deleteEntry: vi.fn(),
  deleteFood: vi.fn(),
  getFood: vi.fn(),
  getFoodByBarcode: vi.fn(),
  createFood: vi.fn(),
  saveMeal: vi.fn(),
  deleteSavedMeal: vi.fn(),
  logSavedMeal: vi.fn(),
  copyMeal: vi.fn(),
  searchFoods: vi.fn(),
}))

import { revalidatePath } from 'next/cache'
import { requireAuth } from '@/lib/auth'
import { getLifterToday } from '@/lib/time-zone'
import { updateProfile } from '@/lib/data/profile'
import { addEntry, copyMeal, deleteEntry, deleteFood, getFood, getFoodByBarcode, logSavedMeal, quickAdd, saveMeal } from '@/lib/data/nutrition'
import { DatabaseError, OffLookupError } from '@/lib/errors'
import { fetchOffProduct } from '@/lib/nutrition/open-food-facts'
import {
  addEntryAction,
  copyMealAction,
  logSavedMealAction,
  deleteEntryAction,
  deleteFoodAction,
  lookupBarcodeAction,
  quickAddAction,
  saveMealAction,
  saveTargetOverridesAction,
} from './actions'

const SESSION_USER_ID = 'session-user'
const FOOD_ID = '11111111-1111-4111-8111-111111111111'
const food = { id: FOOD_ID, name: 'Rice' }

const validEntry = {
  food_id: FOOD_ID,
  logged_on: '2026-12-05',
  meal: 'lunch',
  serving_label: null,
  quantity: 1,
  grams: 150,
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(requireAuth).mockResolvedValue({
    session: { user: { id: SESSION_USER_ID, email: undefined } },
    userId: SESSION_USER_ID,
  })
  vi.mocked(getLifterToday).mockResolvedValue('2026-12-05')
})

describe('addEntryAction', () => {
  it('rejects a future date without writing', async () => {
    const result = await addEntryAction({ ...validEntry, logged_on: '2026-12-06' })

    expect(result).toEqual({ success: false, error: "Can't log food for a future day." })
    expect(addEntry).not.toHaveBeenCalled()
  })

  it('writes with the session user id and revalidates', async () => {
    vi.mocked(getFood).mockResolvedValue(food as never)

    const result = await addEntryAction({ ...validEntry, user_id: 'attacker' })

    expect(result).toEqual({ success: true, data: undefined })
    expect(addEntry).toHaveBeenCalledWith(SESSION_USER_ID, expect.objectContaining({ food }))
    expect(revalidatePath).toHaveBeenCalledWith('/nutrition', 'layout')
    expect(revalidatePath).toHaveBeenCalledWith('/dashboard')
  })

  it('reports a missing food', async () => {
    vi.mocked(getFood).mockResolvedValue(null)

    const result = await addEntryAction(validEntry)

    expect(result).toEqual({ success: false, error: 'That food is no longer available.' })
    expect(addEntry).not.toHaveBeenCalled()
  })

  it('hides raw database messages', async () => {
    vi.mocked(getFood).mockResolvedValue(food as never)
    vi.mocked(addEntry).mockRejectedValue(new DatabaseError('relation "x" exploded'))
    vi.spyOn(console, 'error').mockImplementation(() => {})

    const result = await addEntryAction(validEntry)

    expect(result).toEqual({ success: false, error: "Couldn't save that. Try again." })
  })

  it('lets the login redirect through', async () => {
    const redirectToLogin = Object.assign(new Error('NEXT_REDIRECT'), { digest: 'NEXT_REDIRECT;replace;/login;307;' })
    vi.mocked(requireAuth).mockRejectedValueOnce(redirectToLogin)

    await expect(addEntryAction(validEntry)).rejects.toBe(redirectToLogin)
  })
})

describe('quickAddAction', () => {
  it('returns a validation error for non-numeric kcal', async () => {
    const result = await quickAddAction({ kcal: 'abc' })

    expect(result.success).toBe(false)
    expect(quickAdd).not.toHaveBeenCalled()
  })
})

describe('copyMealAction', () => {
  it('rejects a future target day', async () => {
    const result = await copyMealAction({ from: '2026-12-04', to: '2026-12-06', meal: 'lunch' })

    expect(result).toEqual({ success: false, error: "Can't log food for a future day." })
    expect(copyMeal).not.toHaveBeenCalled()
  })

  it('fails when there was nothing to copy', async () => {
    vi.mocked(copyMeal).mockResolvedValue(0)

    const result = await copyMealAction({ from: '2026-12-04', to: '2026-12-05', meal: 'lunch' })

    expect(result).toEqual({ success: false, error: 'Nothing to copy from that day.' })
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})

describe('deleteFoodAction', () => {
  it('deletes the food as the signed-in user and refreshes the diary', async () => {
    const id = '7f1c2a3b-4d5e-4f60-8a9b-0c1d2e3f4a5b'

    expect((await deleteFoodAction(id)).success).toBe(true)
    expect(deleteFood).toHaveBeenCalledWith(SESSION_USER_ID, id)
    expect(revalidatePath).toHaveBeenCalledWith('/nutrition', 'layout')
  })

  it('rejects an id that is not a uuid without deleting', async () => {
    expect((await deleteFoodAction('not-an-id')).success).toBe(false)
    expect(deleteFood).not.toHaveBeenCalled()
  })
})

describe('lookupBarcodeAction', () => {
  const draft = { name: 'MuscleBlaze Whey', kcal: 391.6, protein_g: 70, carbs_g: 9.5, fat_g: 5.2, serving: null, missing: [] }

  it('normalises the code and returns your own food without asking Open Food Facts', async () => {
    vi.mocked(getFoodByBarcode).mockResolvedValue(food as never)

    expect(await lookupBarcodeAction('036000291452')).toEqual({ success: true, data: { kind: 'own', food } })
    expect(getFoodByBarcode).toHaveBeenCalledWith(SESSION_USER_ID, '0036000291452')
    expect(fetchOffProduct).not.toHaveBeenCalled()
  })

  it('returns the Open Food Facts draft with the normalised barcode', async () => {
    vi.mocked(getFoodByBarcode).mockResolvedValue(null)
    vi.mocked(fetchOffProduct).mockResolvedValue({ kind: 'found', draft })

    expect(await lookupBarcodeAction('8906116953181')).toEqual({
      success: true,
      data: { kind: 'off', barcode: '8906116953181', draft },
    })
  })

  it('returns not found with any name Open Food Facts had', async () => {
    vi.mocked(getFoodByBarcode).mockResolvedValue(null)
    vi.mocked(fetchOffProduct).mockResolvedValue({ kind: 'notFound', name: 'Mystery bar' })

    expect(await lookupBarcodeAction('8906116953181')).toEqual({
      success: true,
      data: { kind: 'notFound', barcode: '8906116953181', name: 'Mystery bar' },
    })
  })

  it('says the lookup failed when Open Food Facts is down', async () => {
    vi.mocked(getFoodByBarcode).mockResolvedValue(null)
    vi.mocked(fetchOffProduct).mockRejectedValue(new OffLookupError('503'))

    expect(await lookupBarcodeAction('8906116953181')).toEqual({
      success: false,
      error: "Couldn't look that up. Try again or type the values.",
    })
  })

  it('reports a misread barcode', async () => {
    expect(await lookupBarcodeAction('8906116953182')).toEqual({
      success: false,
      error: "That barcode didn't read right. Try again.",
    })
    expect(getFoodByBarcode).not.toHaveBeenCalled()
  })
})

describe('logSavedMealAction', () => {
  const input = { savedMealId: '7f1c2a3b-4d5e-4f60-8a9b-0c1d2e3f4a5b', date: '2026-12-05', meal: 'dinner' }

  it('fails when the meal has no foods', async () => {
    vi.mocked(logSavedMeal).mockResolvedValue(0)

    expect(await logSavedMealAction(input)).toEqual({ success: false, error: 'That meal has no foods to log.' })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('succeeds when foods were logged', async () => {
    vi.mocked(logSavedMeal).mockResolvedValue(3)

    expect((await logSavedMealAction(input)).success).toBe(true)
  })
})

describe('saveTargetOverridesAction', () => {
  it('revalidates every screen that shows targets', async () => {
    await saveTargetOverridesAction({ calorie_target_override: 2500, protein_target_override: null })

    expect(revalidatePath).toHaveBeenCalledWith('/nutrition', 'layout')
    expect(revalidatePath).toHaveBeenCalledWith('/dashboard')
  })

  it('rejects an out-of-range override with its limits, without saving', async () => {
    const result = await saveTargetOverridesAction({ calorie_target_override: 700, protein_target_override: null })

    expect(result).toEqual({ success: false, error: 'Calories must be a whole number from 800 to 6,000.' })
    expect(updateProfile).not.toHaveBeenCalled()
  })

  it('saves through updateProfile and revalidates progress and account', async () => {
    const result = await saveTargetOverridesAction({
      calorie_target_override: 2500,
      protein_target_override: null,
    })

    expect(result.success).toBe(true)
    expect(updateProfile).toHaveBeenCalledWith(SESSION_USER_ID, {
      calorie_target_override: 2500,
      protein_target_override: null,
    })
    expect(revalidatePath).toHaveBeenCalledWith('/progress')
    expect(revalidatePath).toHaveBeenCalledWith('/account')
  })
})

describe('id validation', () => {
  it('rejects a non-uuid saved meal id without saving', async () => {
    const meal = { name: 'Lunch', items: [{ food_id: FOOD_ID, serving_label: null, quantity: 1, grams: 100 }] }

    const result = await saveMealAction(meal, 'not-a-uuid')

    expect(result.success).toBe(false)
    expect(saveMeal).not.toHaveBeenCalled()
  })

  it('rejects a non-uuid entry id on delete', async () => {
    const result = await deleteEntryAction('not-a-uuid')

    expect(result.success).toBe(false)
    expect(deleteEntry).not.toHaveBeenCalled()
  })
})

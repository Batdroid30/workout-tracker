import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/auth', () => ({ requireAuth: vi.fn() }))
vi.mock('@/lib/time-zone', () => ({ getLifterToday: vi.fn() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))
vi.mock('@/lib/data/profile', () => ({ updateProfile: vi.fn() }))
vi.mock('@/lib/data/nutrition', () => ({
  addEntry: vi.fn(),
  quickAdd: vi.fn(),
  updateEntry: vi.fn(),
  deleteEntry: vi.fn(),
  deleteFood: vi.fn(),
  getFood: vi.fn(),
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
import { addEntry, copyMeal, deleteEntry, deleteFood, getFood, logSavedMeal, quickAdd, saveMeal } from '@/lib/data/nutrition'
import { DatabaseError } from '@/lib/errors'
import {
  addEntryAction,
  copyMealAction,
  logSavedMealAction,
  deleteEntryAction,
  deleteFoodAction,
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

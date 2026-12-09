import { describe, it, expect } from 'vitest'
import {
  MealSchema,
  DateSchema,
  AddEntrySchema,
  UpdateEntrySchema,
  QuickAddSchema,
  CreateFoodSchema,
  SavedMealSchema,
  TargetOverridesSchema,
} from './schemas'

const FOOD_ID = '123e4567-e89b-42d3-a456-426614174000'

const validAddEntry = {
  food_id: FOOD_ID,
  logged_on: '2026-12-05',
  meal: 'lunch',
  serving_label: '1 bowl',
  quantity: 1.5,
  grams: 300,
}

describe('MealSchema / DateSchema', () => {
  it('accepts a known meal and rejects an unknown one', () => {
    expect(MealSchema.safeParse('dinner').success).toBe(true)
    expect(MealSchema.safeParse('brunch').success).toBe(false)
  })

  it('accepts a real date', () => {
    expect(DateSchema.safeParse('2026-12-05').success).toBe(true)
  })

  it('rejects an impossible calendar date and a wrong format', () => {
    expect(DateSchema.safeParse('2026-02-30').success).toBe(false)
    expect(DateSchema.safeParse('05-12-2026').success).toBe(false)
  })
})

describe('AddEntrySchema', () => {
  it('accepts a valid entry', () => {
    expect(AddEntrySchema.safeParse(validAddEntry).success).toBe(true)
  })

  it('accepts a null serving label', () => {
    expect(AddEntrySchema.safeParse({ ...validAddEntry, serving_label: null }).success).toBe(true)
  })

  it.each([0, 50.5])('rejects quantity %s', (quantity) => {
    expect(AddEntrySchema.safeParse({ ...validAddEntry, quantity }).success).toBe(false)
  })

  it('rejects grams above 5000', () => {
    expect(AddEntrySchema.safeParse({ ...validAddEntry, grams: 5001 }).success).toBe(false)
  })

  it('rejects an invalid meal', () => {
    expect(AddEntrySchema.safeParse({ ...validAddEntry, meal: 'brunch' }).success).toBe(false)
  })
})

describe('UpdateEntrySchema', () => {
  it('accepts a valid update', () => {
    const result = UpdateEntrySchema.safeParse({ id: FOOD_ID, serving_label: null, quantity: 2, grams: 200 })
    expect(result.success).toBe(true)
  })
})

describe('QuickAddSchema', () => {
  const base = { logged_on: '2026-12-05', meal: 'snacks', kcal: 250 }

  it('applies defaults for name and macros', () => {
    const result = QuickAddSchema.parse(base)
    expect(result).toMatchObject({ name: 'Quick add', protein_g: 0, carbs_g: 0, fat_g: 0 })
  })

  it.each([-1, 10001])('rejects kcal %s', (kcal) => {
    expect(QuickAddSchema.safeParse({ ...base, kcal }).success).toBe(false)
  })
})

describe('CreateFoodSchema', () => {
  const per100g = { name: 'Dal', basis: 'per100g', kcal: 116, protein_g: 9, carbs_g: 20, fat_g: 0.4 }

  it('accepts a per100g food', () => {
    expect(CreateFoodSchema.safeParse(per100g).success).toBe(true)
  })

  it('accepts a perServing food with label and grams', () => {
    const food = { ...per100g, basis: 'perServing', serving_label: '1 katori', serving_grams: 150 }
    expect(CreateFoodSchema.safeParse(food).success).toBe(true)
  })

  it('rejects perServing without serving_grams', () => {
    const food = { ...per100g, basis: 'perServing', serving_label: '1 katori' }
    expect(CreateFoodSchema.safeParse(food).success).toBe(false)
  })

  it('rejects perServing without a serving label', () => {
    const food = { ...per100g, basis: 'perServing', serving_grams: 150 }
    expect(CreateFoodSchema.safeParse(food).success).toBe(false)
  })
})

describe('SavedMealSchema', () => {
  const item = { food_id: FOOD_ID, serving_label: '1 bowl', quantity: 1, grams: 200 }

  it('accepts a meal with items', () => {
    expect(SavedMealSchema.safeParse({ name: 'Usual lunch', items: [item] }).success).toBe(true)
  })

  it('rejects an empty items list', () => {
    expect(SavedMealSchema.safeParse({ name: 'Usual lunch', items: [] }).success).toBe(false)
  })
})

describe('TargetOverridesSchema', () => {
  it('accepts values and nulls', () => {
    const result = TargetOverridesSchema.safeParse({ calorie_target_override: 2400, protein_target_override: null })
    expect(result.success).toBe(true)
  })

  it('rejects a calorie override of 799', () => {
    const result = TargetOverridesSchema.safeParse({ calorie_target_override: 799, protein_target_override: 150 })
    expect(result.success).toBe(false)
  })
})

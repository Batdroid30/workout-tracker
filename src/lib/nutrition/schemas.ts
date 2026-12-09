import { z } from 'zod'
import { MEALS } from '@/types/nutrition'
import { BarcodeSchema } from './barcode'

export const MealSchema = z.enum(MEALS)

// Round-trips through Date.UTC so '2026-02-30' is rejected rather than rolled to March.
function isRealCalendarDate(value: string): boolean {
  const [year, month, day] = value.split('-').map(Number)
  const parsed = new Date(Date.UTC(year, month - 1, day))
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  )
}

export const DateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(isRealCalendarDate, 'Not a real calendar date')

const QuantitySchema = z.number().gt(0).max(50)
const GramsSchema = z.number().gt(0).max(5000)
const KcalSchema = z.number().min(0).max(10000)
const MacroGramsSchema = z.number().min(0).max(1000)
const ServingLabelSchema = z.string().min(1).max(30).nullable()

export const AddEntrySchema = z.object({
  food_id: z.string().uuid(),
  logged_on: DateSchema,
  meal: MealSchema,
  serving_label: ServingLabelSchema,
  quantity: QuantitySchema,
  grams: GramsSchema,
})
export type AddEntryInput = z.infer<typeof AddEntrySchema>

export const UpdateEntrySchema = z.object({
  id: z.string().uuid(),
  serving_label: ServingLabelSchema,
  quantity: QuantitySchema,
  grams: GramsSchema,
})
export type UpdateEntryInput = z.infer<typeof UpdateEntrySchema>

export const QuickAddSchema = z.object({
  logged_on: DateSchema,
  meal: MealSchema,
  name: z.string().min(1).max(80).default('Quick add'),
  kcal: KcalSchema,
  protein_g: MacroGramsSchema.default(0),
  carbs_g: MacroGramsSchema.default(0),
  fat_g: MacroGramsSchema.default(0),
})
export type QuickAddInput = z.infer<typeof QuickAddSchema>

export const CreateFoodSchema = z
  .object({
    name: z.string().min(1).max(80),
    basis: z.enum(['per100g', 'perServing']),
    serving_label: z.string().min(1).max(30).optional(),
    serving_grams: GramsSchema.optional(),
    kcal: KcalSchema,
    protein_g: MacroGramsSchema,
    carbs_g: MacroGramsSchema,
    fat_g: MacroGramsSchema,
    barcode: BarcodeSchema.optional(),
    source: z.enum(['user', 'off']).default('user'),
  })
  .superRefine((food, ctx) => {
    if (food.basis !== 'perServing') return
    if (!food.serving_label) {
      ctx.addIssue({ code: 'custom', path: ['serving_label'], message: 'Serving label is required' })
    }
    if (food.serving_grams === undefined) {
      ctx.addIssue({ code: 'custom', path: ['serving_grams'], message: 'Serving grams is required' })
    }
  })
export type CreateFoodInput = z.infer<typeof CreateFoodSchema>

const SavedMealItemSchema = z.object({
  food_id: z.string().uuid(),
  serving_label: ServingLabelSchema,
  quantity: QuantitySchema,
  grams: GramsSchema,
})

export const MAX_SAVED_MEAL_NAME_LENGTH = 60
export const MAX_SAVED_MEAL_ITEMS = 30

export const SavedMealSchema = z.object({
  name: z.string().min(1).max(MAX_SAVED_MEAL_NAME_LENGTH),
  items: z.array(SavedMealItemSchema).min(1).max(MAX_SAVED_MEAL_ITEMS),
})
export type SavedMealInput = z.infer<typeof SavedMealSchema>

// One message per field: the account form shows it as typed, whichever rule failed.
const CALORIE_OVERRIDE_MESSAGE = 'Calories must be a whole number from 800 to 6,000.'
const PROTEIN_OVERRIDE_MESSAGE = 'Protein must be a whole number from 20 to 400 g.'

export const TargetOverridesSchema = z.object({
  calorie_target_override: z.number({ error: CALORIE_OVERRIDE_MESSAGE })
    .int(CALORIE_OVERRIDE_MESSAGE).min(800, CALORIE_OVERRIDE_MESSAGE).max(6000, CALORIE_OVERRIDE_MESSAGE)
    .nullable(),
  protein_target_override: z.number({ error: PROTEIN_OVERRIDE_MESSAGE })
    .int(PROTEIN_OVERRIDE_MESSAGE).min(20, PROTEIN_OVERRIDE_MESSAGE).max(400, PROTEIN_OVERRIDE_MESSAGE)
    .nullable(),
})
export type TargetOverridesInput = z.infer<typeof TargetOverridesSchema>

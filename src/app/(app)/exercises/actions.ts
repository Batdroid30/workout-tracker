'use server'

import { z } from 'zod'
import { getSupabaseServer } from '@/lib/supabase/server'
import { requireAuth } from '@/lib/auth'
import { revalidateAll } from '@/lib/cache'
import { insertCustomExercise } from '@/lib/data/exercises'
import { MUSCLE_GROUP_VALUES, MOVEMENT_PATTERN_VALUES } from '@/lib/exercise-values'

// ── Shared validation data ────────────────────────────────────────────────────

const CreateExerciseSchema = z.object({
  name:              z.string().min(1).max(100),
  muscle_group:      z.enum(MUSCLE_GROUP_VALUES),
  secondary_muscles: z.array(z.enum(MUSCLE_GROUP_VALUES)).default([]),
  movement_pattern:  z.enum(MOVEMENT_PATTERN_VALUES),
  equipment:         z.string().max(100).nullable(),
})

// ILIKE treats % and _ as wildcards and \ as their escape, so a name
// containing them must be escaped to match only itself.
function escapeLikePattern(text: string): string {
  return text.replace(/[\\%_]/g, character => `\\${character}`)
}

// ── Actions ───────────────────────────────────────────────────────────────────

const UpdateExerciseMetaSchema = z.object({
  muscle_group:      z.enum(MUSCLE_GROUP_VALUES).optional(),
  movement_pattern:  z.enum(MOVEMENT_PATTERN_VALUES).optional(),
  secondary_muscles: z.array(z.enum(MUSCLE_GROUP_VALUES)).nullable().optional(),
}).strict()

type UpdateExerciseMetaParams = z.infer<typeof UpdateExerciseMetaSchema>

export async function updateExerciseAction(
  id: string,
  input: UpdateExerciseMetaParams,
): Promise<{ success: true } | { error: string }> {
  const { userId } = await requireAuth()

  const parsed = UpdateExerciseMetaSchema.safeParse(input)
  if (!parsed.success) return { error: 'Invalid input' }
  const updates = parsed.data

  if (!updates.muscle_group && !updates.movement_pattern && updates.secondary_muscles === undefined) {
    return { error: 'No fields to update' }
  }

  const supabase = await getSupabaseServer()

  const { data, error } = await supabase
    .from('exercises')
    .update(updates)
    .eq('id', id)
    .eq('created_by', userId)
    .select('id')

  if (error) return { error: 'Failed to update exercise. Please try again.' }
  // RLS turns an edit to a catalog exercise into "0 rows updated" with no
  // error, so an empty result is the only sign the edit didn't happen.
  if (!data || data.length === 0) return { error: 'Only your own custom exercises can be edited.' }

  revalidateAll()

  return { success: true }
}

export async function createExerciseAction(
  params: z.infer<typeof CreateExerciseSchema>,
): Promise<{ id: string } | { error: string }> {
  const { session } = await requireAuth()

  const parsed = CreateExerciseSchema.safeParse(params)
  if (!parsed.success) return { error: 'Invalid input' }

  const { name, muscle_group, secondary_muscles, movement_pattern, equipment } = parsed.data
  const trimmedName = name.trim()

  const supabase = await getSupabaseServer()

  // Case-insensitive name match. limit(1) rather than maybeSingle(), which
  // errors when several rows match and would hide the duplicate.
  const { data: existing, error: lookupError } = await supabase
    .from('exercises')
    .select('id')
    .ilike('name', escapeLikePattern(trimmedName))
    .limit(1)

  if (lookupError) {
    console.error('Failed to check for a duplicate exercise name:', lookupError.message)
    return { error: 'Failed to create exercise. Please try again.' }
  }
  if (existing && existing.length > 0) return { error: 'An exercise with this name already exists.' }

  try {
    const { id } = await insertCustomExercise(session.user.id, {
      name: trimmedName, muscle_group, secondary_muscles, movement_pattern, equipment,
    })
    revalidateAll()
    return { id }
  } catch (error: unknown) {
    console.error('Failed to create exercise:', error)
    return { error: 'Failed to create exercise. Please try again.' }
  }
}

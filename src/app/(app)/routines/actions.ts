'use server'

import { requireAuth } from '@/lib/auth'
import { z } from 'zod'
import { createRoutine, deleteRoutine, getOwnedRoutine, updateRoutine, CreateRoutineInput } from '@/lib/data/routines'
import { carryProgressionSettings, type RoutineTarget } from '@/lib/routine-update'
import { revalidateAll } from '@/lib/cache'

export async function createRoutineAction(input: CreateRoutineInput) {
  const { userId, session } = await requireAuth()
  const routine = await createRoutine(userId, input)

  revalidateAll()

  return routine
}

export async function deleteRoutineAction(routineId: string) {
  const { userId, session } = await requireAuth()
  await deleteRoutine(routineId, userId)

  revalidateAll()
}

const RoutineTargetsSchema = z.array(z.object({
  exercise_id: z.string().min(1),
  target_sets: z.number().int().min(1).max(100),
  target_reps: z.number().int().min(1).max(100),
})).max(100)

export async function updateRoutineExercisesAction(routineId: string, targets: RoutineTarget[]) {
  const { userId } = await requireAuth()
  const validTargets = RoutineTargetsSchema.parse(targets)

  const routine = await getOwnedRoutine(routineId, userId)
  if (!routine) throw new Error('Routine not found')

  // Goes through updateRoutine rather than a bare delete + insert because it
  // puts the old exercises back if the new ones fail to save.
  await updateRoutine(routineId, userId, {
    title: routine.title,
    notes: routine.notes ?? undefined,
    exercises: carryProgressionSettings(validTargets, routine.rows),
  })

  revalidateAll()
}

export async function updateRoutineDetailsAction(routineId: string, input: CreateRoutineInput) {
  const { userId, session } = await requireAuth()
  await updateRoutine(routineId, userId, input)

  revalidateAll()
}

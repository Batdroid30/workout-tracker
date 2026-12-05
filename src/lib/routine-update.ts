import type { CreateRoutineInput } from '@/lib/data/routines'

export interface RoutineTarget {
  exercise_id: string
  target_sets: number
  target_reps: number
}

interface ExistingRoutineRow {
  exercise_id: string
  progression_model: 'double' | 'rep_sum'
  rep_sum_target: number | null
}

// Updating a routine from a finished workout changes its sets and reps only.
// Each exercise's progression choice is the lifter's own setting, so it is kept;
// exercises new to the routine start on the default.
export function carryProgressionSettings(
  targets: RoutineTarget[],
  existingRows: ExistingRoutineRow[],
): CreateRoutineInput['exercises'] {
  const existingByExercise = new Map(existingRows.map(row => [row.exercise_id, row]))
  return targets.map(target => {
    const existing = existingByExercise.get(target.exercise_id)
    return {
      ...target,
      progression_model: existing?.progression_model ?? 'double',
      rep_sum_target: existing?.rep_sum_target ?? null,
    }
  })
}

import { describe, it, expect } from 'vitest'
import { carryProgressionSettings } from './routine-update'

const existingRows = [
  { exercise_id: 'bench', order_index: 0, target_sets: 4, target_reps: 8, progression_model: 'rep_sum' as const, rep_sum_target: 30 },
  { exercise_id: 'fly', order_index: 1, target_sets: 3, target_reps: 12, progression_model: 'double' as const, rep_sum_target: null },
]

describe('carryProgressionSettings', () => {
  it('keeps the progression settings of exercises already in the routine', () => {
    const exercises = carryProgressionSettings(
      [{ exercise_id: 'bench', target_sets: 3, target_reps: 6 }],
      existingRows,
    )

    expect(exercises).toEqual([
      { exercise_id: 'bench', target_sets: 3, target_reps: 6, progression_model: 'rep_sum', rep_sum_target: 30 },
    ])
  })

  it('gives exercises new to the routine the default progression', () => {
    const exercises = carryProgressionSettings(
      [{ exercise_id: 'squat', target_sets: 5, target_reps: 5 }],
      existingRows,
    )

    expect(exercises).toEqual([
      { exercise_id: 'squat', target_sets: 5, target_reps: 5, progression_model: 'double', rep_sum_target: null },
    ])
  })
})

import { describe, it, expect, vi, beforeEach } from 'vitest'

const mocks = vi.hoisted(() => ({
  requireAuth: vi.fn(),
  getOwnedRoutine: vi.fn(),
  updateRoutine: vi.fn(),
  revalidateAll: vi.fn(),
}))

vi.mock('@/lib/auth', () => ({ requireAuth: mocks.requireAuth }))
vi.mock('@/lib/data/routines', () => ({
  createRoutine: vi.fn(),
  deleteRoutine: vi.fn(),
  getOwnedRoutine: mocks.getOwnedRoutine,
  updateRoutine: mocks.updateRoutine,
}))
vi.mock('@/lib/cache', () => ({ revalidateAll: mocks.revalidateAll }))

import { updateRoutineExercisesAction } from './actions'

describe('updateRoutineExercisesAction', () => {
  const userId = 'user-1'
  const routineId = 'routine-1'
  const ownedRoutine = {
    title: 'Push A',
    notes: 'Heavy day',
    rows: [
      { exercise_id: 'bench', order_index: 0, target_sets: 4, target_reps: 8, progression_model: 'rep_sum', rep_sum_target: 30 },
    ],
  }

  beforeEach(() => {
    vi.clearAllMocks()
    mocks.requireAuth.mockResolvedValue({ userId, session: {} })
    mocks.getOwnedRoutine.mockResolvedValue(ownedRoutine)
    mocks.updateRoutine.mockResolvedValue(undefined)
  })

  it('replaces the exercises through updateRoutine, keeping title, notes and progression', async () => {
    await updateRoutineExercisesAction(routineId, [
      { exercise_id: 'bench', target_sets: 3, target_reps: 6 },
      { exercise_id: 'squat', target_sets: 5, target_reps: 5 },
    ])

    expect(mocks.getOwnedRoutine).toHaveBeenCalledWith(routineId, userId)
    expect(mocks.updateRoutine).toHaveBeenCalledWith(routineId, userId, {
      title: 'Push A',
      notes: 'Heavy day',
      exercises: [
        { exercise_id: 'bench', target_sets: 3, target_reps: 6, progression_model: 'rep_sum', rep_sum_target: 30 },
        { exercise_id: 'squat', target_sets: 5, target_reps: 5, progression_model: 'double', rep_sum_target: null },
      ],
    })
    expect(mocks.revalidateAll).toHaveBeenCalled()
  })

  it('rejects malformed exercises without touching the routine', async () => {
    await expect(
      updateRoutineExercisesAction(routineId, [{ exercise_id: 'bench', target_sets: -1, target_reps: Number.NaN }]),
    ).rejects.toThrow()

    expect(mocks.updateRoutine).not.toHaveBeenCalled()
  })

  it('refuses a routine the lifter does not own or that was deleted', async () => {
    mocks.getOwnedRoutine.mockResolvedValue(null)

    await expect(
      updateRoutineExercisesAction(routineId, [{ exercise_id: 'bench', target_sets: 3, target_reps: 6 }]),
    ).rejects.toThrow()

    expect(mocks.updateRoutine).not.toHaveBeenCalled()
  })
})

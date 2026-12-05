import { describe, it, expect, vi, beforeEach } from 'vitest'

const mocks = vi.hoisted(() => ({ getSupabaseServer: vi.fn(), rpc: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ getSupabaseServer: mocks.getSupabaseServer }))

import { saveActiveWorkout } from './workouts'
import { DatabaseError } from '@/lib/errors'
import type { FinishPayload } from '@/lib/workout-session'

describe('saveActiveWorkout', () => {
  const payload = {
    id: null,
    client_id: 'session-1',
    title: 'Push',
    started_at: new Date('2026-11-20T10:00:00Z'),
    routine_id: 'routine-1',
    exercises: [{
      workout_exercise_id: null,
      order_index: 0,
      superset_group: 'group-1',
      exercise: { id: 'ex-1', name: 'Bench' },
      sets: [
        { id: 's1', set_number: 1, weight_kg: 80, reps: 5, rpe: 8, is_warmup: false, completed: true, saved: false,
          rpe_source: 'prompt', suggested_weight_kg: 82.5, suggested_reps: 5 },
        { id: 's2', set_number: 2, weight_kg: 80, reps: 5, rpe: null, is_warmup: false, completed: false, saved: false },
        { id: 's3', set_number: 3, weight_kg: 80, reps: 4, rpe: null, is_warmup: false, completed: true, saved: false },
      ],
    }],
  } as unknown as FinishPayload

  const savedReply = {
    workout_id: 'workout-1',
    started_at: '2026-11-20T10:00:00+00:00',
    already_saved: false,
    sets: [{ id: 'set-1', exercise_id: 'ex-1', weight_kg: 80, reps: 5, is_warmup: false, set_number: 1 }],
  }

  const sent = () => mocks.rpc.mock.calls[0][1]

  beforeEach(() => {
    mocks.rpc.mockReset()
    mocks.rpc.mockResolvedValue({ data: savedReply, error: null })
    mocks.getSupabaseServer.mockResolvedValue({ rpc: mocks.rpc })
  })

  it('saves the whole workout in one database call', async () => {
    await saveActiveWorkout('user-1', payload, { weekType: 'strength', isDeload: false })
    expect(mocks.rpc).toHaveBeenCalledTimes(1)
    expect(mocks.rpc.mock.calls[0][0]).toBe('save_workout')
    expect(sent().p_user_id).toBe('user-1')
  })

  it('sends the session save id so a retry is recognised', async () => {
    await saveActiveWorkout('user-1', payload, { weekType: 'strength', isDeload: false })
    expect(sent().p_workout).toMatchObject({ client_id: 'session-1', routine_id: 'routine-1' })
  })

  it('stores the week type and deload flag on the workout row', async () => {
    await saveActiveWorkout('user-1', payload, { weekType: 'strength', isDeload: false })
    expect(sent().p_workout).toMatchObject({ week_type: 'strength', is_deload: false })
  })

  it('stores nulls when the week is unknown', async () => {
    await saveActiveWorkout('user-1', payload, { weekType: null, isDeload: null })
    expect(sent().p_workout).toMatchObject({ week_type: null, is_deload: null })
  })

  it('sends only completed sets, with rpe source and the shown suggestion, null when absent', async () => {
    await saveActiveWorkout('user-1', payload, { weekType: 'strength', isDeload: false })
    const [exercise] = sent().p_exercises
    expect(exercise).toMatchObject({ exercise_id: 'ex-1', superset_group: 'group-1' })
    expect(exercise.sets).toHaveLength(2)
    expect(exercise.sets[0]).toMatchObject({ weight_kg: 80, reps: 5, rpe: 8, rpe_source: 'prompt', suggested_weight_kg: 82.5, suggested_reps: 5 })
    expect(exercise.sets[1]).toMatchObject({ reps: 4, rpe_source: null, suggested_weight_kg: null, suggested_reps: null })
  })

  it('returns the saved workout and its sets named for PR checks', async () => {
    const result = await saveActiveWorkout('user-1', payload, { weekType: null, isDeload: null })
    expect(result.workout).toEqual({ id: 'workout-1', started_at: '2026-11-20T10:00:00+00:00' })
    expect(result.savedSets).toEqual([
      { id: 'set-1', exerciseId: 'ex-1', exerciseName: 'Bench', weight_kg: 80, reps: 5, is_warmup: false, set_number: 1 },
    ])
  })

  it('returns the earlier copy when the session was already saved', async () => {
    mocks.rpc.mockResolvedValue({ data: { ...savedReply, already_saved: true }, error: null })
    const result = await saveActiveWorkout('user-1', payload, { weekType: null, isDeload: null })
    expect(result.workout.id).toBe('workout-1')
    expect(result.alreadySaved).toBe(true)
  })

  it('names the exercises the save skipped because they were deleted mid-session', async () => {
    mocks.rpc.mockResolvedValue({ data: { ...savedReply, skipped_exercise_ids: ['ex-1'] }, error: null })
    const result = await saveActiveWorkout('user-1', payload, { weekType: null, isDeload: null })
    expect(result.skippedExerciseNames).toEqual(['Bench'])
  })

  // Before the migration the function doesn't send the field at all.
  it('skips nothing when the reply has no skipped list', async () => {
    const result = await saveActiveWorkout('user-1', payload, { weekType: null, isDeload: null })
    expect(result.skippedExerciseNames).toEqual([])
  })

  it('says a first save was not already saved', async () => {
    const result = await saveActiveWorkout('user-1', payload, { weekType: null, isDeload: null })
    expect(result.alreadySaved).toBe(false)
  })

  it('throws a DatabaseError when the save fails', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'boom' } })
    await expect(saveActiveWorkout('user-1', payload, { weekType: null, isDeload: null })).rejects.toBeInstanceOf(DatabaseError)
  })

  it('throws a DatabaseError when the reply is not the expected shape', async () => {
    mocks.rpc.mockResolvedValue({ data: { workout_id: 7 }, error: null })
    await expect(saveActiveWorkout('user-1', payload, { weekType: null, isDeload: null })).rejects.toBeInstanceOf(DatabaseError)
  })
})

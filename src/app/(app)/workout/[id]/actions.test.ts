import { describe, it, expect, vi, beforeEach } from 'vitest'

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  requireAuth: vi.fn(),
  getSupabaseServer: vi.fn(),
  revalidateAll: vi.fn(),
  rebuildPersonalRecords: vi.fn(),
}))

vi.mock('@/lib/auth', () => ({ auth: mocks.auth, requireAuth: mocks.requireAuth }))
vi.mock('@/lib/supabase/server', () => ({ getSupabaseServer: mocks.getSupabaseServer }))
vi.mock('@/lib/cache', () => ({ revalidateAll: mocks.revalidateAll }))
vi.mock('@/lib/data/personal-records', () => ({ rebuildPersonalRecords: mocks.rebuildPersonalRecords }))

import {
  updateWorkoutMetaAction,
  updateHistoricalSetAction,
  deleteHistoricalExerciseAction,
} from './actions'

// Helper to build a chainable supabase-client mock where each query terminates
// in either a `single()` for ownership reads or an awaited update/delete.
function buildSupabase(opts: {
  ownerLookup: { data: any; error: any } | null
  mutationError?: any
}) {
  const update = vi.fn().mockReturnThis()
  const del    = vi.fn().mockReturnThis()
  const eqMutation = vi.fn().mockResolvedValue({ error: opts.mutationError ?? null })

  const single = vi.fn().mockResolvedValue(opts.ownerLookup ?? { data: null, error: null })
  const eqSelect = vi.fn().mockReturnValue({ single })
  const select = vi.fn().mockReturnValue({ eq: eqSelect })

  // First .from() call → ownership select, second .from() call → mutation
  let call = 0
  const from = vi.fn(() => {
    call += 1
    if (call === 1) return { select }
    return {
      update: update.mockReturnValue({ eq: eqMutation }),
      delete: del.mockReturnValue({ eq: eqMutation }),
    }
  })

  return { client: { from }, update, del, eqMutation }
}

describe('updateHistoricalSetAction', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.auth.mockResolvedValue({ user: { id: 'user-A' } })
    mocks.requireAuth.mockResolvedValue({ userId: 'user-A', session: { supabaseAccessToken: 'token' } })
    mocks.rebuildPersonalRecords.mockResolvedValue(undefined)
  })

  it('throws Unauthorized when there is no session', async () => {
    mocks.requireAuth.mockRejectedValue(new Error('Unauthorized'))
    await expect(updateHistoricalSetAction('s-1', 100, 5)).rejects.toThrow('Unauthorized')
  })

  it('throws when the set does not exist', async () => {
    const { client } = buildSupabase({
      ownerLookup: { data: null, error: { message: 'no rows' } },
    })
    mocks.getSupabaseServer.mockResolvedValue(client)
    await expect(updateHistoricalSetAction('s-1', 100, 5)).rejects.toThrow('Set not found')
  })

  it('throws Unauthorized when another user tries to mutate the set', async () => {
    const { client, eqMutation } = buildSupabase({
      ownerLookup: {
        data: { workout_exercises: { workouts: { user_id: 'user-B' } } },
        error: null,
      },
    })
    mocks.getSupabaseServer.mockResolvedValue(client)

    await expect(updateHistoricalSetAction('s-1', 100, 5)).rejects.toThrow('Unauthorized')
    // Mutation must NOT have been issued
    expect(eqMutation).not.toHaveBeenCalled()
    expect(mocks.revalidateAll).not.toHaveBeenCalled()
  })

  it('updates the set when the caller owns it', async () => {
    const { client, eqMutation } = buildSupabase({
      ownerLookup: {
        data: { workout_exercises: { workouts: { user_id: 'user-A' } } },
        error: null,
      },
    })
    mocks.getSupabaseServer.mockResolvedValue(client)

    await updateHistoricalSetAction('s-1', 100, 5)
    expect(eqMutation).toHaveBeenCalledWith('id', 's-1')
    expect(mocks.revalidateAll).toHaveBeenCalledOnce()
  })
})

describe('deleteHistoricalExerciseAction', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.auth.mockResolvedValue({ user: { id: 'user-A' } })
    mocks.requireAuth.mockResolvedValue({ userId: 'user-A', session: { supabaseAccessToken: 'token' } })
    mocks.rebuildPersonalRecords.mockResolvedValue(undefined)
  })

  it('throws Unauthorized when there is no session', async () => {
    mocks.requireAuth.mockRejectedValue(new Error('Unauthorized'))
    await expect(deleteHistoricalExerciseAction('we-1')).rejects.toThrow('Unauthorized')
  })

  it('throws when the workout_exercise does not exist', async () => {
    const { client } = buildSupabase({
      ownerLookup: { data: null, error: { message: 'no rows' } },
    })
    mocks.getSupabaseServer.mockResolvedValue(client)
    await expect(deleteHistoricalExerciseAction('we-1')).rejects.toThrow('Exercise not found')
  })

  it('throws Unauthorized when another user owns the parent workout', async () => {
    const { client, eqMutation } = buildSupabase({
      ownerLookup: { data: { workouts: { user_id: 'user-B' } }, error: null },
    })
    mocks.getSupabaseServer.mockResolvedValue(client)

    await expect(deleteHistoricalExerciseAction('we-1')).rejects.toThrow('Unauthorized')
    expect(eqMutation).not.toHaveBeenCalled()
    expect(mocks.revalidateAll).not.toHaveBeenCalled()
  })

  it('deletes when the caller owns the parent workout', async () => {
    const { client, eqMutation } = buildSupabase({
      ownerLookup: { data: { workouts: { user_id: 'user-A' } }, error: null },
    })
    mocks.getSupabaseServer.mockResolvedValue(client)

    await deleteHistoricalExerciseAction('we-1')
    expect(eqMutation).toHaveBeenCalledWith('id', 'we-1')
    expect(mocks.revalidateAll).toHaveBeenCalledOnce()
  })
})

describe('personal records after a history edit', () => {
  const setOwner = { data: { workout_exercises: { workouts: { user_id: 'user-A' } } }, error: null }
  const exerciseOwner = { data: { workouts: { user_id: 'user-A' } }, error: null }

  beforeEach(() => {
    vi.clearAllMocks()
    mocks.requireAuth.mockResolvedValue({ userId: 'user-A', session: {} })
    mocks.rebuildPersonalRecords.mockResolvedValue(undefined)
  })

  it('rebuilds them after a set is edited', async () => {
    mocks.getSupabaseServer.mockResolvedValue(buildSupabase({ ownerLookup: setOwner }).client)

    const result = await updateHistoricalSetAction('s-1', 100, 5)

    expect(result).toEqual({})
    expect(mocks.rebuildPersonalRecords).toHaveBeenCalledWith('user-A')
  })

  it('rebuilds them after an exercise is deleted', async () => {
    mocks.getSupabaseServer.mockResolvedValue(buildSupabase({ ownerLookup: exerciseOwner }).client)

    const result = await deleteHistoricalExerciseAction('we-1')

    expect(result).toEqual({})
    expect(mocks.rebuildPersonalRecords).toHaveBeenCalledWith('user-A')
  })

  it('keeps the edit and warns when the rebuild fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    mocks.getSupabaseServer.mockResolvedValue(buildSupabase({ ownerLookup: setOwner }).client)
    mocks.rebuildPersonalRecords.mockRejectedValue(new Error('rebuild failed'))

    const result = await updateHistoricalSetAction('s-1', 100, 5)

    expect(result.prError).toMatch(/personal records/i)
    expect(mocks.revalidateAll).toHaveBeenCalledOnce()
  })

  it('leaves them alone when the delete itself fails', async () => {
    mocks.getSupabaseServer.mockResolvedValue(
      buildSupabase({ ownerLookup: exerciseOwner, mutationError: { message: 'boom' } }).client,
    )

    await expect(deleteHistoricalExerciseAction('we-1')).rejects.toThrow('boom')
    expect(mocks.rebuildPersonalRecords).not.toHaveBeenCalled()
  })
})

describe('input checks', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.requireAuth.mockResolvedValue({ userId: 'user-A', session: {} })
  })

  it.each([
    ['negative weight', -5, 5],
    ['NaN reps', 100, Number.NaN],
    ['fractional reps', 100, 2.5],
    ['absurd weight', 5000, 5],
  ])('rejects a set edit with %s before touching the database', async (_label, weight, reps) => {
    await expect(updateHistoricalSetAction('s-1', weight, reps)).rejects.toThrow()
    expect(mocks.getSupabaseServer).not.toHaveBeenCalled()
  })

  it('rejects a workout title longer than 100 characters', async () => {
    await expect(updateWorkoutMetaAction('w-1', 'x'.repeat(101), 3600, null)).rejects.toThrow()
    expect(mocks.getSupabaseServer).not.toHaveBeenCalled()
  })

  it('rejects a negative workout duration', async () => {
    await expect(updateWorkoutMetaAction('w-1', 'Push', -60, null)).rejects.toThrow()
    expect(mocks.getSupabaseServer).not.toHaveBeenCalled()
  })
})

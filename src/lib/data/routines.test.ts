import { describe, it, expect, vi, beforeEach } from 'vitest'

const mocks = vi.hoisted(() => ({ getSupabaseServer: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ getSupabaseServer: mocks.getSupabaseServer }))

import { updateRoutine } from './routines'

type Result = { data?: unknown; error: { message: string } | null }

// A stand-in for the Supabase query builder: every chain resolves to the result
// for the last write method called, and each insert takes the next queued result.
function fakeSupabase(insertResults: Result[], snapshot: unknown[]) {
  const insertCalls: unknown[] = []
  const from = () => {
    let result: Result = { error: null }
    const builder = {
      update: () => builder,
      delete: () => builder,
      eq: () => builder,
      select: () => { result = { data: snapshot, error: null }; return builder },
      insert: (rows: unknown) => {
        insertCalls.push(rows)
        result = insertResults.shift() ?? { error: null }
        return builder
      },
      then: (resolve: (value: Result) => void) => resolve(result),
    }
    return builder
  }
  return { client: { from }, insertCalls }
}

describe('updateRoutine', () => {
  const snapshot = [{ exercise_id: 'bench', order_index: 0, target_sets: 4, target_reps: 8, progression_model: 'double', rep_sum_target: null }]
  const input = { title: 'Push A', exercises: [{ exercise_id: 'squat', target_sets: 5, target_reps: 5 }] }

  beforeEach(() => vi.clearAllMocks())

  it('puts the old exercises back when the new ones fail to save', async () => {
    const fake = fakeSupabase([{ error: { message: 'fk violation' } }, { error: null }], snapshot)
    mocks.getSupabaseServer.mockResolvedValue(fake.client)

    await expect(updateRoutine('routine-1', 'user-1', input)).rejects.toThrow('previous exercises restored')
    expect(fake.insertCalls[1]).toEqual([{ ...snapshot[0], routine_id: 'routine-1' }])
  })

  it('says so when putting the old exercises back also fails', async () => {
    const fake = fakeSupabase([{ error: { message: 'fk violation' } }, { error: { message: 'connection lost' } }], snapshot)
    mocks.getSupabaseServer.mockResolvedValue(fake.client)

    await expect(updateRoutine('routine-1', 'user-1', input)).rejects.toThrow('could not be restored')
  })
})

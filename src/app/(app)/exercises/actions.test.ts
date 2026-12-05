import { describe, it, expect, vi, beforeEach } from 'vitest'

const mocks = vi.hoisted(() => ({
  requireAuth: vi.fn(),
  getSupabaseServer: vi.fn(),
  insertCustomExercise: vi.fn(),
  revalidateAll: vi.fn(),
}))

vi.mock('@/lib/auth', () => ({ requireAuth: mocks.requireAuth }))
vi.mock('@/lib/supabase/server', () => ({ getSupabaseServer: mocks.getSupabaseServer }))
vi.mock('@/lib/data/exercises', () => ({ insertCustomExercise: mocks.insertCustomExercise }))
vi.mock('@/lib/cache', () => ({ revalidateAll: mocks.revalidateAll }))

import { updateExerciseAction } from './actions'

type Result = { data?: unknown; error: { message: string } | null }

// Stand-in for the Supabase query builder that records every filter applied
// and resolves to the given result.
function fakeSupabase(result: Result) {
  const calls: unknown[][] = []
  const builder = {
    update: (...args: unknown[]) => { calls.push(['update', ...args]); return builder },
    select: (...args: unknown[]) => { calls.push(['select', ...args]); return builder },
    eq: (...args: unknown[]) => { calls.push(['eq', ...args]); return builder },
    then: (resolve: (value: Result) => void) => resolve(result),
  }
  return { client: { from: () => builder }, calls }
}

const userId = 'user-1'

beforeEach(() => {
  vi.clearAllMocks()
  mocks.requireAuth.mockResolvedValue({ userId, session: { user: { id: userId } } })
})

describe('updateExerciseAction', () => {
  it('only updates exercises the caller created', async () => {
    const fake = fakeSupabase({ data: [{ id: 'ex-1' }], error: null })
    mocks.getSupabaseServer.mockResolvedValue(fake.client)

    const result = await updateExerciseAction('ex-1', { muscle_group: 'chest' })

    expect(result).toEqual({ success: true })
    expect(fake.calls).toContainEqual(['eq', 'created_by', userId])
  })

  // RLS blocks catalog rows without an error, so "0 rows updated" must not
  // be reported as success.
  it('reports an error when no row was updated', async () => {
    mocks.getSupabaseServer.mockResolvedValue(fakeSupabase({ data: [], error: null }).client)

    const result = await updateExerciseAction('catalog-ex', { muscle_group: 'chest' })

    expect(result).toEqual({ error: expect.stringMatching(/your own/i) })
    expect(mocks.revalidateAll).not.toHaveBeenCalled()
  })
})

describe('updateExerciseAction input', () => {
  it('rejects fields other than muscles and movement', async () => {
    const crafted = { muscle_group: 'chest', name: 'Renamed' } as Parameters<typeof updateExerciseAction>[1]

    const result = await updateExerciseAction('ex-1', crafted)

    expect(result).toEqual({ error: 'Invalid input' })
    expect(mocks.getSupabaseServer).not.toHaveBeenCalled()
  })

  it('rejects an unknown muscle group', async () => {
    const crafted = { muscle_group: 'tail' } as unknown as Parameters<typeof updateExerciseAction>[1]

    const result = await updateExerciseAction('ex-1', crafted)

    expect(result).toEqual({ error: 'Invalid input' })
    expect(mocks.getSupabaseServer).not.toHaveBeenCalled()
  })
})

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

import { createExerciseAction, updateExerciseAction } from './actions'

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

describe('createExerciseAction duplicate check', () => {
  const input: Parameters<typeof createExerciseAction>[0] = {
    name: 'Cable_Fly', muscle_group: 'chest', secondary_muscles: [], movement_pattern: 'isolation', equipment: null,
  }

  function duplicateLookup(result: Result) {
    const ilike = vi.fn()
    const builder = {
      select: () => builder,
      ilike: (...args: unknown[]) => { ilike(...args); return builder },
      limit: () => builder,
      then: (resolve: (value: Result) => void) => resolve(result),
    }
    return { client: { from: () => builder }, ilike }
  }

  beforeEach(() => {
    mocks.insertCustomExercise.mockResolvedValue({ id: 'new-ex' })
  })

  // In ILIKE, _ matches any one character, so "Cable_Fly" would also match
  // "Cable Fly" and wrongly report a duplicate.
  it('matches the name literally, escaping LIKE wildcards', async () => {
    const lookup = duplicateLookup({ data: [], error: null })
    mocks.getSupabaseServer.mockResolvedValue(lookup.client)

    await createExerciseAction(input)

    expect(lookup.ilike).toHaveBeenCalledWith('name', 'Cable\\_Fly')
  })

  it('finds a duplicate even when several exercises share the name', async () => {
    mocks.getSupabaseServer.mockResolvedValue(duplicateLookup({ data: [{ id: 'a' }, { id: 'b' }], error: null }).client)

    const result = await createExerciseAction(input)

    expect(result).toEqual({ error: expect.stringMatching(/already exists/i) })
    expect(mocks.insertCustomExercise).not.toHaveBeenCalled()
  })

  it('does not create the exercise when the duplicate check fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    mocks.getSupabaseServer.mockResolvedValue(duplicateLookup({ data: null, error: { message: 'db down' } }).client)

    const result = await createExerciseAction(input)

    expect(result).toHaveProperty('error')
    expect(mocks.insertCustomExercise).not.toHaveBeenCalled()
  })
})

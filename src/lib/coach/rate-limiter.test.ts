import { describe, it, expect, vi, beforeEach } from 'vitest'

const mocks = vi.hoisted(() => ({ getSupabaseServer: vi.fn(), rpc: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ getSupabaseServer: mocks.getSupabaseServer }))

import { claimCoachMessage, DAILY_MESSAGE_LIMIT } from './rate-limiter'
import { recordCoachTokens, releaseCoachMessage } from '@/lib/data/coach'
import { DatabaseError } from '@/lib/errors'

describe('claimCoachMessage', () => {
  beforeEach(() => {
    mocks.rpc.mockReset()
    mocks.getSupabaseServer.mockResolvedValue({ rpc: mocks.rpc })
  })

  // No time zone: the window is the last 24 hours, so a lifter can't move
  // "midnight" by changing the tz cookie.
  it('counts and records the message in one database call, over a rolling 24 hours', async () => {
    mocks.rpc.mockResolvedValue({ data: 'usage-1', error: null })
    await expect(claimCoachMessage('user-1')).resolves.toBe('usage-1')
    expect(mocks.rpc).toHaveBeenCalledTimes(1)
    expect(mocks.rpc).toHaveBeenCalledWith('claim_coach_message', {
      p_user_id: 'user-1', p_daily_limit: DAILY_MESSAGE_LIMIT,
    })
  })

  it('returns null once today’s limit is reached', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: null })
    await expect(claimCoachMessage('user-1')).resolves.toBeNull()
  })

  it('throws a DatabaseError when the claim fails', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'boom' } })
    await expect(claimCoachMessage('user-1')).rejects.toBeInstanceOf(DatabaseError)
  })
})

describe('recordCoachTokens', () => {
  beforeEach(() => {
    mocks.rpc.mockReset()
    mocks.getSupabaseServer.mockResolvedValue({ rpc: mocks.rpc })
  })

  it('fills in the tokens on the row the claim made', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: null })
    await recordCoachTokens('usage-1', 120, 340)
    expect(mocks.rpc).toHaveBeenCalledWith('record_coach_tokens', { p_usage_id: 'usage-1', p_tokens_in: 120, p_tokens_out: 340 })
  })

  it('throws a DatabaseError when recording fails', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'boom' } })
    await expect(recordCoachTokens('usage-1', 1, 1)).rejects.toBeInstanceOf(DatabaseError)
  })
})

describe('releaseCoachMessage', () => {
  beforeEach(() => {
    mocks.rpc.mockReset()
    mocks.getSupabaseServer.mockResolvedValue({ rpc: mocks.rpc })
  })

  it('gives back the message a failed reply claimed', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: null })
    await releaseCoachMessage('usage-1')
    expect(mocks.rpc).toHaveBeenCalledWith('release_coach_message', { p_usage_id: 'usage-1' })
  })

  it('throws a DatabaseError when releasing fails', async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: { message: 'boom' } })
    await expect(releaseCoachMessage('usage-1')).rejects.toBeInstanceOf(DatabaseError)
  })
})

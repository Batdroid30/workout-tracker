import { describe, it, expect, vi, beforeEach } from 'vitest'

const mocks = vi.hoisted(() => ({ getSupabaseServer: vi.fn(), rpc: vi.fn(), getLifterTimeZone: vi.fn() }))
vi.mock('@/lib/supabase/server', () => ({ getSupabaseServer: mocks.getSupabaseServer }))
vi.mock('@/lib/time-zone', () => ({ getLifterTimeZone: mocks.getLifterTimeZone }))

import { claimCoachMessage, DAILY_MESSAGE_LIMIT } from './rate-limiter'
import { recordCoachTokens } from '@/lib/data/coach'
import { DatabaseError } from '@/lib/errors'

describe('claimCoachMessage', () => {
  beforeEach(() => {
    mocks.rpc.mockReset()
    mocks.getSupabaseServer.mockResolvedValue({ rpc: mocks.rpc })
    mocks.getLifterTimeZone.mockResolvedValue('Asia/Kolkata')
  })

  it('counts and records the message in one database call, by the lifter’s day', async () => {
    mocks.rpc.mockResolvedValue({ data: 'usage-1', error: null })
    await expect(claimCoachMessage('user-1')).resolves.toBe('usage-1')
    expect(mocks.rpc).toHaveBeenCalledTimes(1)
    expect(mocks.rpc).toHaveBeenCalledWith('claim_coach_message', {
      p_user_id: 'user-1', p_time_zone: 'Asia/Kolkata', p_daily_limit: DAILY_MESSAGE_LIMIT,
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

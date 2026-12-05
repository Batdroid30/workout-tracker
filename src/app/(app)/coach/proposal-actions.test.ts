import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { CoachProposal } from '@/lib/coach/proposals'

vi.mock('@/lib/auth', () => ({ requireAuth: vi.fn() }))
vi.mock('@/lib/cache', () => ({ revalidateAll: vi.fn() }))
vi.mock('@/lib/data/coach', () => ({ getMessageProposal: vi.fn(), transitionProposalStatus: vi.fn() }))
vi.mock('@/lib/coach/apply-deps', () => ({ buildApplyDeps: vi.fn(() => ({})) }))
vi.mock('@/lib/coach/apply-proposal', () => ({ applyProposal: vi.fn() }))

import { requireAuth } from '@/lib/auth'
import { revalidateAll } from '@/lib/cache'
import { getMessageProposal, transitionProposalStatus } from '@/lib/data/coach'
import { buildApplyDeps } from '@/lib/coach/apply-deps'
import { applyProposal } from '@/lib/coach/apply-proposal'
import { applyCoachProposalAction, dismissCoachProposalAction } from './proposal-actions'

const USER_ID = 'user-1'

const PROPOSAL: CoachProposal = {
  id: 'p-1',
  status: 'pending',
  label: 'New routine',
  kind: 'routine',
  title: 'Legs',
  notes: null,
  exercises: [{ name: 'Back Squat', exercise_id: 'squat', target_sets: 5, target_reps: 5 }],
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(requireAuth).mockResolvedValue({ session: { user: { id: USER_ID } }, userId: USER_ID } as Awaited<ReturnType<typeof requireAuth>>)
  vi.mocked(getMessageProposal).mockResolvedValue(PROPOSAL)
  vi.mocked(transitionProposalStatus).mockResolvedValue(true)
})

describe('applyCoachProposalAction', () => {
  it('lets the login redirect through before reading anything', async () => {
    const redirectToLogin = Object.assign(new Error('NEXT_REDIRECT'), { digest: 'NEXT_REDIRECT;replace;/login;307;' })
    vi.mocked(requireAuth).mockRejectedValueOnce(redirectToLogin)

    await expect(applyCoachProposalAction('m-1', 'p-1')).rejects.toBe(redirectToLogin)
    expect(getMessageProposal).not.toHaveBeenCalled()
  })

  it('reads the proposal as the caller and applies it with the caller\'s deps', async () => {
    vi.mocked(applyProposal).mockResolvedValue({ status: 'applied', href: '/routines/r-1/edit' })

    const result = await applyCoachProposalAction('m-1', 'p-1')

    expect(getMessageProposal).toHaveBeenCalledWith('m-1', USER_ID, 'p-1')
    expect(buildApplyDeps).toHaveBeenCalledWith(USER_ID)
    expect(result).toEqual({ status: 'applied', href: '/routines/r-1/edit' })
  })

  it('claims the proposal before applying it, and revalidates', async () => {
    vi.mocked(applyProposal).mockResolvedValue({ status: 'applied', href: '/routines/r-1/edit' })

    await applyCoachProposalAction('m-1', 'p-1')

    expect(transitionProposalStatus).toHaveBeenCalledTimes(1)
    expect(transitionProposalStatus).toHaveBeenCalledWith('m-1', USER_ID, 'p-1', { from: 'pending', to: 'applied' })
    expect(vi.mocked(transitionProposalStatus).mock.invocationCallOrder[0])
      .toBeLessThan(vi.mocked(applyProposal).mock.invocationCallOrder[0])
    expect(revalidateAll).toHaveBeenCalled()
  })

  // Two taps at once: the second finds the claim taken and applies nothing.
  it('applies nothing when another tap already claimed the proposal', async () => {
    vi.mocked(transitionProposalStatus).mockResolvedValue(false)

    expect(await applyCoachProposalAction('m-1', 'p-1')).toEqual({ status: 'already_applied' })
    expect(applyProposal).not.toHaveBeenCalled()
  })

  it.each([
    { status: 'stale' as const, message: 'Legs changed since; ask again.' },
    { status: 'failed' as const, message: 'Couldn\'t create Legs; try again.' },
  ])('hands the proposal back when the result is $status', async result => {
    vi.mocked(applyProposal).mockResolvedValue(result)

    expect(await applyCoachProposalAction('m-1', 'p-1')).toEqual(result)
    expect(transitionProposalStatus).toHaveBeenLastCalledWith('m-1', USER_ID, 'p-1', { from: 'applied', to: 'pending' })
  })

  it('hands the proposal back when applying throws', async () => {
    vi.mocked(applyProposal).mockRejectedValue(new Error('boom'))

    const result = await applyCoachProposalAction('m-1', 'p-1')

    expect(result.status).toBe('failed')
    expect(transitionProposalStatus).toHaveBeenLastCalledWith('m-1', USER_ID, 'p-1', { from: 'applied', to: 'pending' })
  })

  it('answers an already-applied proposal without claiming or writing', async () => {
    vi.mocked(getMessageProposal).mockResolvedValue({ ...PROPOSAL, status: 'applied' })
    vi.mocked(applyProposal).mockResolvedValue({ status: 'already_applied' })

    expect(await applyCoachProposalAction('m-1', 'p-1')).toEqual({ status: 'already_applied' })
    expect(transitionProposalStatus).not.toHaveBeenCalled()
  })

  it('fails without applying when the message is not the caller\'s', async () => {
    vi.mocked(getMessageProposal).mockResolvedValue(null)

    const result = await applyCoachProposalAction('m-1', 'p-1')

    expect(result.status).toBe('failed')
    expect(applyProposal).not.toHaveBeenCalled()
  })
})

describe('dismissCoachProposalAction', () => {
  it('dismisses a proposal only while it is still pending', async () => {
    expect(await dismissCoachProposalAction('m-1', 'p-1')).toEqual({ ok: true })
    expect(transitionProposalStatus).toHaveBeenCalledWith('m-1', USER_ID, 'p-1', { from: 'pending', to: 'dismissed' })
  })

  it('reports it applied when a Confirm got there first', async () => {
    vi.mocked(transitionProposalStatus).mockResolvedValue(false)

    expect(await dismissCoachProposalAction('m-1', 'p-1')).toEqual({ ok: false, error: 'Already applied.' })
  })

  it('never dismisses an applied proposal', async () => {
    vi.mocked(getMessageProposal).mockResolvedValue({ ...PROPOSAL, status: 'applied' })

    expect(await dismissCoachProposalAction('m-1', 'p-1')).toEqual({ ok: false, error: 'Already applied.' })
    expect(transitionProposalStatus).not.toHaveBeenCalled()
  })

  it('refuses a message that is not the caller\'s', async () => {
    vi.mocked(getMessageProposal).mockResolvedValue(null)

    expect((await dismissCoachProposalAction('m-1', 'p-1')).ok).toBe(false)
    expect(transitionProposalStatus).not.toHaveBeenCalled()
  })
})

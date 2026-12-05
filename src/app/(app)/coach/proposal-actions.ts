'use server'

import { z } from 'zod'
import { requireAuth } from '@/lib/auth'
import { revalidateAll } from '@/lib/cache'
import { applyProposal, type ApplyResult } from '@/lib/coach/apply-proposal'
import { buildApplyDeps } from '@/lib/coach/apply-deps'
import { getMessageProposal, transitionProposalStatus } from '@/lib/data/coach'

const ProposalRefSchema = z.object({
  messageId:  z.string().min(1).max(100),
  proposalId: z.string().min(1).max(100),
})

const NOT_FOUND = 'That suggestion is no longer available.'

// Hands a claimed proposal back so the lifter can confirm it again. If this
// fails too, the proposal shows as applied though nothing changed; that is
// logged, and the lifter can ask the coach again.
async function releaseClaim(messageId: string, userId: string, proposalId: string): Promise<void> {
  try {
    await transitionProposalStatus(messageId, userId, proposalId, { from: 'applied', to: 'pending' })
  } catch (error: unknown) {
    console.error(`Could not hand back coach proposal ${proposalId} after it failed to apply:`, error)
  }
}

export async function applyCoachProposalAction(messageId: string, proposalId: string): Promise<ApplyResult> {
  const { userId } = await requireAuth()
  if (!ProposalRefSchema.safeParse({ messageId, proposalId }).success) {
    return { status: 'failed', message: NOT_FOUND }
  }

  let claimed = false
  try {
    const proposal = await getMessageProposal(messageId, userId, proposalId)
    if (!proposal) return { status: 'failed', message: NOT_FOUND }
    // Applied or dismissed: applyProposal answers without writing anything.
    if (proposal.status !== 'pending') return await applyProposal(proposal, buildApplyDeps(userId))

    // Claimed before applying, so a second tap (or a retry after a lost
    // response) finds it already applied instead of applying it twice.
    claimed = await transitionProposalStatus(messageId, userId, proposalId, { from: 'pending', to: 'applied' })
    if (!claimed) return { status: 'already_applied' }

    const result = await applyProposal(proposal, buildApplyDeps(userId))
    if (result.status !== 'applied') {
      claimed = false
      await releaseClaim(messageId, userId, proposalId)
    }
    revalidateAll()
    return result
  } catch (error: unknown) {
    console.error(`Failed to apply coach proposal ${proposalId}:`, error)
    if (claimed) await releaseClaim(messageId, userId, proposalId)
    return { status: 'failed', message: 'Couldn\'t apply that; try again.' }
  }
}

export async function dismissCoachProposalAction(
  messageId: string,
  proposalId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { userId } = await requireAuth()
  if (!ProposalRefSchema.safeParse({ messageId, proposalId }).success) {
    return { ok: false, error: NOT_FOUND }
  }

  try {
    const proposal = await getMessageProposal(messageId, userId, proposalId)
    if (!proposal) return { ok: false, error: NOT_FOUND }
    if (proposal.status === 'applied') return { ok: false, error: 'Already applied.' }
    if (proposal.status === 'dismissed') return { ok: true }

    // Only a still-pending proposal is dismissed, so a Confirm tapped at the
    // same moment can't be overwritten.
    const dismissed = await transitionProposalStatus(messageId, userId, proposalId, { from: 'pending', to: 'dismissed' })
    revalidateAll()
    return dismissed ? { ok: true } : { ok: false, error: 'Already applied.' }
  } catch (error: unknown) {
    console.error(`Failed to dismiss coach proposal ${proposalId}:`, error)
    return { ok: false, error: 'Couldn\'t update that; try again.' }
  }
}

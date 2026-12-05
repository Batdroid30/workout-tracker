import { claimCoachMessageSlot } from '@/lib/data/coach'

export const DAILY_MESSAGE_LIMIT = 10

/**
 * Records one coach message against the limit, counted over the last 24 hours.
 * Returns the usage row's id, or null when the limit is reached.
 */
export async function claimCoachMessage(userId: string): Promise<string | null> {
  return claimCoachMessageSlot(userId, DAILY_MESSAGE_LIMIT)
}

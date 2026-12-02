import { claimCoachMessageSlot } from '@/lib/data/coach'
import { getLifterTimeZone } from '@/lib/time-zone'

export const DAILY_MESSAGE_LIMIT = 10

/**
 * Records one coach message against today's limit, counted from midnight where
 * the lifter is. Returns the usage row's id, or null when the limit is reached.
 */
export async function claimCoachMessage(userId: string): Promise<string | null> {
  return claimCoachMessageSlot(userId, await getLifterTimeZone(), DAILY_MESSAGE_LIMIT)
}

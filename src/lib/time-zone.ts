import { cookies } from 'next/headers'
import { localDateString, TIME_ZONE_COOKIE, toTimeZone } from '@/lib/time'

const FALLBACK_TIME_ZONE = 'UTC'

/** The lifter's time zone from the cookie their phone sets; UTC until it has been set. */
export async function getLifterTimeZone(): Promise<string> {
  const cookieStore = await cookies()
  return toTimeZone(cookieStore.get(TIME_ZONE_COOKIE)?.value) ?? FALLBACK_TIME_ZONE
}

/** Today's "YYYY-MM-DD" where the lifter is. */
export async function getLifterToday(now: Date = new Date()): Promise<string> {
  return localDateString(now, await getLifterTimeZone())
}

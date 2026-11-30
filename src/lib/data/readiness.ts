import { cache } from 'react'
import { getSupabaseServer } from '@/lib/supabase/server'
import { DatabaseError } from '@/lib/errors'
import { shiftDateString } from '@/lib/time'
import { getLifterToday } from '@/lib/time-zone'
import type { ReadinessLog } from '@/types/database'

export const getTodayReadiness = cache(async (userId: string): Promise<ReadinessLog | null> => {
  const supabase = await getSupabaseServer()
  // The lifter's calendar day, so an early-morning check-in counts for today, not UTC's yesterday.
  const today = await getLifterToday()

  const { data, error } = await supabase
    .from('readiness_logs')
    .select('*')
    .eq('user_id', userId)
    .eq('logged_at', today)
    .maybeSingle()

  if (error) {
    console.error('Failed to fetch today readiness:', error.message)
    throw new DatabaseError('Failed to fetch today readiness', error)
  }

  return data
})

export const getRecentReadinessLogs = cache(async (userId: string, days: number = 7): Promise<ReadinessLog[]> => {
  const supabase = await getSupabaseServer()
  const sinceDateStr = shiftDateString(await getLifterToday(), -days)

  const { data, error } = await supabase
    .from('readiness_logs')
    .select('*')
    .eq('user_id', userId)
    .gte('logged_at', sinceDateStr)
    .order('logged_at', { ascending: false })

  if (error) {
    console.error('Failed to fetch recent readiness logs:', error.message)
    throw new DatabaseError('Failed to fetch recent readiness logs', error)
  }

  return data || []
})

export async function saveReadiness(
  userId: string, 
  data: { sleep_score: number; soreness_score: number; energy_score: number }, 
): Promise<ReadinessLog> {
  const supabase = await getSupabaseServer()
  // Saved under the lifter's calendar day — the same day Home and the workout screen read back.
  const today = await getLifterToday()

  const { data: result, error } = await supabase
    .from('readiness_logs')
    .upsert({
      user_id: userId,
      sleep_score: data.sleep_score,
      soreness_score: data.soreness_score,
      energy_score: data.energy_score,
      logged_at: today,
    }, {
      onConflict: 'user_id, logged_at'
    })
    .select()
    .single()

  if (error) {
    console.error('Failed to save readiness log:', error.message)
    throw new DatabaseError('Failed to save readiness log', error)
  }

  return result
}

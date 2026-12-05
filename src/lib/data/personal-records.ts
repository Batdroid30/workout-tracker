import { getSupabaseServer } from '@/lib/supabase/server'
import { DatabaseError } from '@/lib/errors'
import { evaluateAndSaveAllPRs } from '@/lib/data/stats'

// personal_records keeps a copy of each record's value, so deleting or editing
// the sets behind a record leaves it stale. Wipe the user's PRs and rebuild
// them from the sets that remain so the dashboard matches their history.
export async function rebuildPersonalRecords(userId: string): Promise<void> {
  const supabase = await getSupabaseServer()
  const { error } = await supabase.from('personal_records').delete().eq('user_id', userId)
  if (error) throw new DatabaseError(`Failed to reset PRs: ${error.message}`, error)
  await evaluateAndSaveAllPRs(userId)
}

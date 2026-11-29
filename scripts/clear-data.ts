import { createClient } from '@supabase/supabase-js'
import * as dotenv from 'dotenv'
import { join } from 'path'

// Deletes EVERY user's PRs, sets, workouts and custom exercises with the
// service-role key. Running it with the normal .env.local wipes production, so
// it does nothing unless you name the database you mean to wipe:
//
//   npx tsx scripts/clear-data.ts --confirm=<project-ref>   (e.g. abcdefghijklmnop)
//   npx tsx scripts/clear-data.ts --confirm=local           (a local Supabase)

dotenv.config({ path: join(__dirname, '../.env.local') })

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('Missing Supabase credentials. Ensure .env.local has NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

/** "local" for a local Supabase, otherwise the project ref in https://<ref>.supabase.co. */
function databaseName(url: string): string {
  const { hostname } = new URL(url)
  if (hostname === 'localhost' || hostname === '127.0.0.1') return 'local'
  return hostname.split('.')[0]
}

const target = databaseName(supabaseUrl)
const confirmed = process.argv.find(arg => arg.startsWith('--confirm='))?.slice('--confirm='.length)

if (confirmed !== target) {
  console.error(`This would delete ALL users' workout data in "${target}". Nothing was deleted.`)
  console.error(`If that's really what you want, run it again with --confirm=${target}`)
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseServiceKey)
const ALL_ROWS = '00000000-0000-0000-0000-000000000000'

async function clearTable(table: string, label: string): Promise<void> {
  const { error } = await supabase.from(table).delete().neq('id', ALL_ROWS)
  if (error) throw new Error(`${label}: ${error.message}`)
  console.log(`✓ Cleared ${label}`)
}

async function clearData(): Promise<void> {
  console.log(`🗑️ Clearing workout data in "${target}"...`)
  await clearTable('personal_records', 'Personal Records')
  await clearTable('sets', 'Sets')
  await clearTable('workout_exercises', 'Workout Exercises')
  await clearTable('workouts', 'Workouts')

  const { error } = await supabase.from('exercises').delete().eq('is_custom', true)
  if (error) throw new Error(`Custom Exercises: ${error.message}`)
  console.log('✓ Cleared Custom Exercises')

  console.log('\n✨ Database cleared successfully!')
}

clearData().catch((error: unknown) => {
  console.error('\n❌ Failed to clear data:', error instanceof Error ? error.message : error)
  process.exit(1)
})

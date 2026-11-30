import { createClient } from '@supabase/supabase-js'
import * as dotenv from 'dotenv'
import { randomBytes } from 'crypto'
import { writeFileSync } from 'fs'
import { join } from 'path'

// Creates (or resets the password of) the account the Playwright tests sign in
// with, and saves its login to .env.e2e.local — git-ignored, never committed.
// The password is random and never printed. Run it again to rotate it.
//
//   npx tsx scripts/create-e2e-user.ts --confirm=<project-ref>

dotenv.config({ path: join(__dirname, '../.env.local') })

const E2E_EMAIL = 'e2e-runner@lifts.app'
const OUTPUT_FILE = join(__dirname, '../.env.e2e.local')

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('Missing Supabase credentials. Ensure .env.local has NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

const target = new URL(supabaseUrl).hostname.split('.')[0]
const confirmed = process.argv.find(arg => arg.startsWith('--confirm='))?.slice('--confirm='.length)
if (confirmed !== target) {
  console.error(`This would create or reset the test account ${E2E_EMAIL} in "${target}". Nothing was changed.`)
  console.error(`To go ahead, run it again with --confirm=${target}`)
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, { auth: { persistSession: false } })

async function findUserId(email: string): Promise<string | null> {
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw new Error(`Listing users failed: ${error.message}`)
    const match = data.users.find(user => user.email === email)
    if (match) return match.id
    if (data.users.length < 200) return null
  }
}

async function upsertTestUser(password: string): Promise<'created' | 'reset'> {
  const existingId = await findUserId(E2E_EMAIL)
  if (existingId) {
    const { error } = await supabase.auth.admin.updateUserById(existingId, { password, email_confirm: true })
    if (error) throw new Error(`Resetting the test account failed: ${error.message}`)
    return 'reset'
  }
  const { error } = await supabase.auth.admin.createUser({ email: E2E_EMAIL, password, email_confirm: true })
  if (error) throw new Error(`Creating the test account failed: ${error.message}`)
  return 'created'
}

async function main(): Promise<void> {
  const password = randomBytes(24).toString('base64url')
  const outcome = await upsertTestUser(password)
  writeFileSync(OUTPUT_FILE, `E2E_EMAIL=${E2E_EMAIL}\nE2E_PASSWORD=${password}\n`, { mode: 0o600 })
  console.log(`Test account ${E2E_EMAIL} ${outcome} in "${target}". Login saved to .env.e2e.local (not committed).`)
}

main().catch((error: unknown) => {
  console.error('Failed:', error instanceof Error ? error.message : error)
  process.exit(1)
})

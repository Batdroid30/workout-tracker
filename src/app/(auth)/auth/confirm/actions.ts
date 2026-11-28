'use server'

import { redirect } from 'next/navigation'
import { getSupabaseServer } from '@/lib/supabase/server'
import { confirmEmailLink } from './confirm-email-link'

// Runs only when the lifter taps the button. Email link scanners fetch the
// link but never submit the form, so they can't use the one-time token up.
export async function confirmResetLink(formData: FormData): Promise<never> {
  const params = new URLSearchParams({
    token_hash: String(formData.get('token_hash') ?? ''),
    type: String(formData.get('type') ?? ''),
  })
  const supabase = await getSupabaseServer()
  const next = await confirmEmailLink(params, link => supabase.auth.verifyOtp(link))
  redirect(next)
}

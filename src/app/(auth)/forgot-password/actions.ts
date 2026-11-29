'use server'

import { getSupabaseServer } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { trustedSiteOrigin } from '@/lib/site-url'

export async function forgotPassword(formData: FormData) {
  const email = formData.get('email') as string
  if (!email) redirect('/forgot-password?error=Email+is+required')

  // Only configured addresses — never request headers — so a reset link can't point at another site.
  const origin = trustedSiteOrigin(process.env, (await headers()).get('origin'))
  if (!origin) {
    console.error('Password reset needs NEXT_PUBLIC_SITE_URL (or a Vercel domain) to build the email link')
    redirect('/forgot-password?error=Password+reset+is+unavailable+right+now.+Try+again+later.')
  }

  const supabase = await getSupabaseServer()
  await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/reset-password`,
  })

  // Always show success — don't reveal whether the email exists
  redirect('/forgot-password?sent=1')
}

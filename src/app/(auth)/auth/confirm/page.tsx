import { redirect } from 'next/navigation'
import { SubmitButton } from '@/components/ui/SubmitButton'
import { confirmResetLink } from './actions'
import { BAD_LINK_PATH, readResetLink } from './confirm-email-link'

type Props = {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}

export const metadata = { title: 'Reset password | Lifts' }

function toSearchParams(query: Awaited<Props['searchParams']>): URLSearchParams {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (typeof value === 'string') params.set(key, value)
  }
  return params
}

// The reset email links here. Opening the page doesn't use the one-time token —
// only tapping the button does — so email link scanners can't burn it first.
export default async function ConfirmResetPage({ searchParams }: Props) {
  const link = readResetLink(toSearchParams(await searchParams))
  if (!link) redirect(BAD_LINK_PATH)

  return (
    <form action={confirmResetLink} className="space-y-4">
      <div className="mb-5">
        <h2 className="t-display-s">Reset your password</h2>
        <p className="t-caption mt-1">Tap below to choose a new password.</p>
      </div>

      <input type="hidden" name="token_hash" value={link.token_hash} />
      <input type="hidden" name="type" value={link.type} />

      <SubmitButton type="submit" className="w-full" pendingText="Checking link...">
        Reset my password
      </SubmitButton>
    </form>
  )
}

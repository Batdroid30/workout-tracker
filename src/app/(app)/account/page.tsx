import { User } from 'lucide-react'
import { requireAuth } from '@/lib/auth'
import { getProfile } from '@/lib/data/profile'
import { getLatestBodyweight } from '@/lib/data/bodyweight'
import { resolveCalculatedTargets } from '@/lib/nutrition/targets'
import { BackButton } from '@/components/ui/BackButton'
import { ClearDataButton } from '@/components/profile/ClearDataButton'
import { ProfileForm } from '../profile/ProfileForm'
import { getTrainingCycle } from '@/lib/data/training-cycle'
import { TrainingCycleSection } from '@/components/account/TrainingCycleSection'
import { LongBreakCard } from '@/components/dashboard/LongBreakCard'

export default async function AccountPage() {
  const { userId, session } = await requireAuth()
  const [profile, trainingCycle, latestBodyweight] = await Promise.all([
    getProfile(userId),
    getTrainingCycle(userId),
    getLatestBodyweight(userId),
  ])
  const calculatedTargets = resolveCalculatedTargets(profile, latestBodyweight?.weight_kg ?? null)
  const displayName = profile?.first_name
    ? `${profile.first_name}${profile.last_name ? ` ${profile.last_name}` : ''}`
    : 'Your account'

  return (
    <div className="min-h-screen px-5 pt-4 pb-28">
      <div className="-ml-2 mb-2">
        <BackButton fallbackHref="/dashboard" />
      </div>

      <header className="flex items-center gap-4 mb-6">
        <div className="w-14 h-14 rounded-control overflow-hidden flex items-center justify-center shrink-0 bg-surface-raised border-2 border-border-strong">
          {profile?.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element -- avatar is resized on the phone before upload; next/image would only add optimisation cost
            <img src={profile.avatar_url} alt="" className="w-full h-full object-cover" />
          ) : (
            <User className="w-7 h-7 text-tertiary" aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0">
          <h1 className="t-title-1 truncate">{displayName}</h1>
          <p className="t-caption mt-0.5 truncate">{session.user.email}</p>
        </div>
      </header>

      <ProfileForm profile={profile} userEmail={session.user.email || ''} calculatedTargets={calculatedTargets} />

      {trainingCycle.offerRestart && (
        <div className="mt-8">
          <LongBreakCard missedWeeks={trainingCycle.missedWeeks} />
        </div>
      )}

      <TrainingCycleSection cycle={trainingCycle} hasPhase={Boolean(profile?.phase_started_at)} />

      <section className="mt-10 pt-6 border-t border-border">
        <h2 className="t-title-3 mb-2">Danger zone</h2>
        <ClearDataButton />
      </section>
    </div>
  )
}

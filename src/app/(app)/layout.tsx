import { BottomNav } from '@/components/layout/BottomNav'
import { WorkoutBar } from '@/components/layout/WorkoutBar'
import { PullToRefresh } from '@/components/layout/PullToRefresh'
import { PageTransition } from '@/components/layout/PageTransition'
import { TimeZoneCookie } from '@/components/layout/TimeZoneCookie'
import { ActiveWorkoutOwner } from '@/components/layout/ActiveWorkoutOwner'
import { requireAuth } from '@/lib/auth'
import { redirect } from 'next/navigation'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { session } = await requireAuth()
  if (!session?.user?.id) {
    redirect('/login')
  }

  return (
    <PullToRefresh>
      <TimeZoneCookie />
      <ActiveWorkoutOwner userId={session.user.id} />
      <main className="flex-1">
        <PageTransition>{children}</PageTransition>
      </main>
      <WorkoutBar />
      <BottomNav />
    </PullToRefresh>
  )
}

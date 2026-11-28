import { requireAuth } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { RoutineBuilderClient } from '@/components/routines/RoutineBuilderClient'
import { getRoutineById } from '@/lib/data/routines'

export const metadata = {
  title: 'Edit routine | Lifts',
  description: 'Edit your workout routine',
}

export default async function EditRoutinePage({ params }: { params: Promise<{ id: string }> }) {
  const { session } = await requireAuth()
  const { id } = await params

  const routine = await loadOwnRoutine(id, session.user.id)
  // redirect() throws to work, so it stays outside any try/catch.
  if (!routine) redirect('/routines')

  return <RoutineBuilderClient userId={session.user.id} initialRoutine={routine} />
}

// A missing routine, someone else's routine, or a failed fetch all send the lifter back to the list.
async function loadOwnRoutine(id: string, userId: string) {
  try {
    const routine = await getRoutineById(id, userId)
    return routine.user_id === userId ? routine : null
  } catch (error: unknown) {
    console.error('Failed to load routine for editing', id, error)
    return null
  }
}

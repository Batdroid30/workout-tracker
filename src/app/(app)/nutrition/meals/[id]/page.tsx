import { notFound } from 'next/navigation'
import { z } from 'zod'
import { requireAuth } from '@/lib/auth'
import { getSavedMeal } from '@/lib/data/nutrition'
import { SavedMealEditor } from '@/components/nutrition'

const NEW_MEAL_ID = 'new'

interface SavedMealPageProps {
  params: Promise<{ id: string }>
}

export default async function SavedMealPage({ params }: SavedMealPageProps) {
  const { userId } = await requireAuth()
  const { id } = await params
  if (id === NEW_MEAL_ID) return <SavedMealEditor meal={null} />

  // A malformed id would make the query fail; under RLS another user's meal reads as null.
  if (!z.string().uuid().safeParse(id).success) notFound()
  const meal = await getSavedMeal(userId, id)
  if (!meal) notFound()

  return <SavedMealEditor key={meal.id} meal={meal} />
}

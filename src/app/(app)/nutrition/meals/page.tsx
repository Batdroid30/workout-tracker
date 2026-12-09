import Link from 'next/link'
import { Plus } from 'lucide-react'
import { requireAuth } from '@/lib/auth'
import { getSavedMeals } from '@/lib/data/nutrition'
import { Card, getButtonClassName } from '@/components/ui'
import { BackButton } from '@/components/ui/BackButton'
import { SavedMealRow } from '@/components/nutrition'

export default async function SavedMealsPage() {
  const { userId } = await requireAuth()
  const meals = await getSavedMeals(userId)

  return (
    <div className="min-h-screen px-5 pb-28 max-w-[600px] mx-auto space-y-4">
      <header className="flex items-center gap-2 pt-4">
        <BackButton fallbackHref="/nutrition" />
        <h1 className="t-title-1 truncate">Saved meals</h1>
      </header>
      {meals.length === 0 ? (
        <Card>
          <p className="t-body-sm">
            No saved meals yet. Save the foods you eat together, then log them in one tap from Add food.
          </p>
        </Card>
      ) : (
        <Card padding="none" className="px-4">
          <ul className="divide-y divide-border">
            {meals.map(meal => <SavedMealRow key={meal.id} meal={meal} href={`/nutrition/meals/${meal.id}`} />)}
          </ul>
        </Card>
      )}
      <Link href="/nutrition/meals/new" className={getButtonClassName({ variant: 'primary' })}>
        <Plus className="h-4 w-4" aria-hidden="true" />
        New meal
      </Link>
    </div>
  )
}

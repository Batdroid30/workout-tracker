import { redirect } from 'next/navigation'
import { requireAuth } from '@/lib/auth'
import { getLifterToday } from '@/lib/time-zone'
import { getMyFoods, getRecentFoods, getSavedMeals } from '@/lib/data/nutrition'
import { diaryDayLabel, isAfterDate } from '@/lib/nutrition/dates'
import type { DiaryTarget } from '@/lib/nutrition/food-forms'
import { ADD_FOOD_CREDIT, MEAL_LABELS } from '@/lib/nutrition/labels'
import { DateSchema, MealSchema } from '@/lib/nutrition/schemas'
import { BackButton } from '@/components/ui/BackButton'
import { AddFoodFlow } from '@/components/nutrition'

type SearchParam = string | string[] | undefined

interface AddFoodPageProps {
  searchParams: Promise<{ date?: SearchParam; meal?: SearchParam }>
}

// The diary always links here with both values; anything else is a hand-edited URL.
function parseTarget(params: { date?: SearchParam; meal?: SearchParam }, today: string): DiaryTarget | null {
  const date = DateSchema.safeParse(params.date)
  const meal = MealSchema.safeParse(params.meal)
  if (!date.success || !meal.success || isAfterDate(date.data, today)) return null
  return { date: date.data, meal: meal.data }
}

export default async function AddFoodPage({ searchParams }: AddFoodPageProps) {
  const { userId } = await requireAuth()
  const today = await getLifterToday()
  const target = parseTarget(await searchParams, today)
  if (!target) redirect('/nutrition')

  const [recents, savedMeals, myFoods] = await Promise.all([
    getRecentFoods(userId),
    getSavedMeals(userId),
    getMyFoods(userId),
  ])

  return (
    <div className="min-h-screen px-5 pb-28 max-w-[600px] mx-auto space-y-4">
      <header className="flex items-center gap-2 pt-4">
        <BackButton fallbackHref={`/nutrition?date=${target.date}`} />
        <div className="min-w-0">
          <h1 className="t-title-1 truncate">Add to {MEAL_LABELS[target.meal]}</h1>
          <p className="t-caption truncate">{diaryDayLabel(target.date, today)}</p>
        </div>
      </header>
      <AddFoodFlow target={target} recents={recents} savedMeals={savedMeals} myFoods={myFoods} />
      <p className="t-caption px-1 text-tertiary">{ADD_FOOD_CREDIT}</p>
    </div>
  )
}

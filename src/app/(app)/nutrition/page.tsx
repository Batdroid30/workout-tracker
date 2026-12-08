import { redirect } from 'next/navigation'
import { requireAuth } from '@/lib/auth'
import { getLifterToday } from '@/lib/time-zone'
import { getDiaryDay, getFood } from '@/lib/data/nutrition'
import { getProfile } from '@/lib/data/profile'
import { getLatestBodyweight } from '@/lib/data/bodyweight'
import { isAfterDate, shiftDate } from '@/lib/nutrition/dates'
import { sumMacros } from '@/lib/nutrition/macros'
import { DateSchema } from '@/lib/nutrition/schemas'
import { resolveNutritionTargets } from '@/lib/nutrition/targets'
import { DateNav, DaySummaryCard, DiaryLinks, EmptyDayPrompt, MealSection } from '@/components/nutrition'
import { MEALS, type Food, type FoodLogEntry } from '@/types/nutrition'

interface NutritionPageProps {
  searchParams: Promise<{ date?: string | string[] }>
}

// A malformed or future date can only come from a hand-edited URL; today is the useful answer.
function resolveDiaryDate(requested: string | string[] | undefined, today: string): string | null {
  if (requested === undefined) return today
  const parsed = DateSchema.safeParse(requested)
  if (!parsed.success || isAfterDate(parsed.data, today)) return null
  return parsed.data
}

// Entry snapshots don't carry servings; the entry sheet's serving picker needs the food itself.
async function getFoodsForEntries(userId: string, entries: FoodLogEntry[]): Promise<Food[]> {
  const foodIds = [...new Set(entries.flatMap(entry => (entry.food_id ? [entry.food_id] : [])))]
  const foods = await Promise.all(foodIds.map(foodId => getFood(userId, foodId)))
  return foods.filter((food): food is Food => food !== null)
}

export default async function NutritionPage({ searchParams }: NutritionPageProps) {
  const { userId } = await requireAuth()
  const today = await getLifterToday()
  const date = resolveDiaryDate((await searchParams).date, today)
  if (!date) redirect('/nutrition')

  const [entries, yesterdayEntries, profile, latestBodyweight] = await Promise.all([
    getDiaryDay(userId, date),
    getDiaryDay(userId, shiftDate(date, -1)),
    getProfile(userId),
    getLatestBodyweight(userId),
  ])
  const foods = await getFoodsForEntries(userId, entries)
  const targets = resolveNutritionTargets(profile, latestBodyweight?.weight_kg ?? null)
  const yesterdayMeals = MEALS.filter(meal => yesterdayEntries.some(entry => entry.meal === meal))

  return (
    <div className="min-h-screen px-5 pb-28 max-w-[600px] mx-auto space-y-3">
      <DateNav date={date} today={today} />
      <DaySummaryCard totals={sumMacros(entries)} targets={targets} />
      {entries.length === 0 && <EmptyDayPrompt date={date} yesterdayMeals={yesterdayMeals} />}
      {MEALS.map(meal => {
        const mealEntries = entries.filter(entry => entry.meal === meal)
        return (
          <MealSection
            key={meal}
            meal={meal}
            entries={mealEntries}
            date={date}
            hasYesterday={yesterdayMeals.includes(meal)}
            foods={foods.filter(food => mealEntries.some(entry => entry.food_id === food.id))}
          />
        )
      })}
      <DiaryLinks />
    </div>
  )
}

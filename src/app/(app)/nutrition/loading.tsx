import { Card, Skeleton } from '@/components/ui'
import { MEALS } from '@/types/nutrition'

// Mirrors the diary layout: date header, day summary, then one card per meal.
export default function NutritionLoading() {
  return (
    <div className="min-h-screen px-5 pb-28 max-w-[600px] mx-auto space-y-3" aria-busy="true">
      <div className="flex items-center justify-between gap-2 pt-4">
        <Skeleton className="h-11 w-11 rounded-pill" />
        <div className="flex flex-col items-center gap-2">
          <Skeleton className="h-7 w-28" />
          <Skeleton className="h-3 w-40" />
        </div>
        <Skeleton className="h-11 w-11 rounded-pill" />
      </div>
      <Card className="space-y-4">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-1.5 w-full rounded-pill" />
        <Skeleton className="h-5 w-32" />
        <Skeleton className="h-1.5 w-full rounded-pill" />
      </Card>
      {MEALS.map(meal => (
        <Card key={meal}>
          <Skeleton className="h-5 w-24" />
          <Skeleton className="mt-4 h-10 w-28 rounded-pill" />
        </Card>
      ))}
    </div>
  )
}

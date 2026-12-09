import { Card, Skeleton } from '@/components/ui'

// Without this, the diary's skeleton would show here. Mirrors the page: header, average card, then day rows.
export default function NutritionHistoryLoading() {
  return (
    <div className="min-h-screen px-5 pb-28 max-w-[600px] mx-auto space-y-4" aria-busy="true">
      <div className="flex items-center gap-2 pt-4">
        <Skeleton className="h-11 w-11 rounded-pill" />
        <Skeleton className="h-7 w-32" />
      </div>
      <Card className="space-y-2">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-4 w-32" />
      </Card>
      <Card className="space-y-3">
        {['first', 'second', 'third', 'fourth', 'fifth'].map(row => <Skeleton key={row} className="h-12 w-full" />)}
      </Card>
    </div>
  )
}

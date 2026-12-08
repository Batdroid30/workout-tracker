import { Card, Skeleton } from '@/components/ui'

// Without this, the diary's skeleton would show here. Mirrors the list: header, rows, then the button.
export default function SavedMealsLoading() {
  return (
    <div className="min-h-screen px-5 pb-28 max-w-[600px] mx-auto space-y-4" aria-busy="true">
      <div className="flex items-center gap-2 pt-4">
        <Skeleton className="h-11 w-11 rounded-pill" />
        <Skeleton className="h-7 w-40" />
      </div>
      <Card className="space-y-3">
        {['first', 'second', 'third'].map(row => <Skeleton key={row} className="h-10 w-full" />)}
      </Card>
      <Skeleton className="h-12 w-full rounded-pill" />
    </div>
  )
}

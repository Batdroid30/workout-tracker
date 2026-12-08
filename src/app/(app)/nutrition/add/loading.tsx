import { Skeleton } from '@/components/ui'

// Mirrors the add-food layout: header, the two add buttons, search, tabs, then rows.
export default function AddFoodLoading() {
  return (
    <div className="min-h-screen px-5 pb-28 max-w-[600px] mx-auto space-y-4" aria-busy="true">
      <div className="flex items-center gap-2 pt-4">
        <Skeleton className="h-11 w-11 rounded-pill" />
        <div className="space-y-2">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-3 w-20" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Skeleton className="h-12 rounded-pill" />
        <Skeleton className="h-12 rounded-pill" />
      </div>
      <Skeleton className="h-12 w-full rounded-control" />
      <div className="flex gap-2">
        <Skeleton className="h-11 w-24 rounded-pill" />
        <Skeleton className="h-11 w-32 rounded-pill" />
        <Skeleton className="h-11 w-28 rounded-pill" />
      </div>
      {['first', 'second', 'third', 'fourth'].map(row => <Skeleton key={row} className="h-12 w-full" />)}
    </div>
  )
}

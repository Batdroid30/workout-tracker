import Link from 'next/link'
import { cn } from '@/lib/utils'

// Targets need body stats; every nutrition card without them points to the same place to add them.
export function MissingTargetsPrompt({ className }: { className?: string }) {
  return (
    <p className={cn('t-body-sm', className)}>
      Add your height, age, sex and a bodyweight in{' '}
      <Link href="/account" className="font-medium text-primary underline underline-offset-4">your account</Link>{' '}
      to see calorie and protein targets.
    </p>
  )
}

import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { Card } from '@/components/ui'

const DIARY_LINKS = [
  { label: 'History', href: '/nutrition/history' },
  { label: 'Saved meals', href: '/nutrition/meals' },
] as const

export function DiaryLinks() {
  return (
    <footer className="space-y-3">
      <Card padding="none" className="divide-y divide-border">
        {DIARY_LINKS.map(link => (
          <Link
            key={link.href}
            href={link.href}
            className="focus-ring flex min-h-12 items-center justify-between px-4 t-body text-primary"
          >
            {link.label}
            <ChevronRight className="h-4 w-4 text-tertiary" aria-hidden="true" />
          </Link>
        ))}
      </Card>
      <p className="t-caption px-1 text-tertiary">
        Food data from the Indian Nutrient Databank (INDB, 2024), built on IFCT 2017 (ICMR-NIN),
        and USDA FoodData Central.
      </p>
    </footer>
  )
}

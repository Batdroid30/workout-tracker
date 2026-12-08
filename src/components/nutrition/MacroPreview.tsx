import type { Macros } from '@/types/nutrition'

export function MacroPreview({ macros }: { macros: Macros }) {
  const cells = [
    { label: 'Calories', value: macros.kcal.toLocaleString('en-GB'), unit: 'kcal' },
    { label: 'Protein', value: macros.protein_g, unit: 'g' },
    { label: 'Carbs', value: macros.carbs_g, unit: 'g' },
    { label: 'Fat', value: macros.fat_g, unit: 'g' },
  ]
  return (
    <dl className="grid grid-cols-2 gap-3 rounded-control bg-surface-raised p-3" aria-live="polite">
      {cells.map(cell => (
        <div key={cell.label}>
          <dt className="t-label text-secondary">{cell.label}</dt>
          <dd className="t-value-sm">
            {cell.value}
            <span className="t-caption text-secondary"> {cell.unit}</span>
          </dd>
        </div>
      ))}
    </dl>
  )
}

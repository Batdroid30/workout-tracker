import type { InputHTMLAttributes } from 'react'
import { Input } from '@/components/ui'

interface FormFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
}

export function FormField({ label, ...inputProps }: FormFieldProps) {
  return (
    <label className="block min-w-0">
      <span className="t-label text-secondary">{label}</span>
      <Input className="mt-1" {...inputProps} />
    </label>
  )
}

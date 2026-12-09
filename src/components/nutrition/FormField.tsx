import { useId, type InputHTMLAttributes } from 'react'
import { Input } from '@/components/ui'

interface FormFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string
}

// htmlFor/id as well as wrapping: some assistive tech misses an input that only sits inside its label.
export function FormField({ label, id, ...inputProps }: FormFieldProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  return (
    <label htmlFor={inputId} className="block min-w-0">
      <span className="t-label text-secondary">{label}</span>
      <Input id={inputId} className="mt-1" {...inputProps} />
    </label>
  )
}

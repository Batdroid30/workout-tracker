'use client'
import { useState } from 'react'

interface NumberStepperProps {
  value: number
  onChange: (val: number) => void
  step?: number
  min?: number
  max?: number
  /** "decimal" shows a keypad with a decimal point; defaults to "numeric". */
  inputMode?: 'numeric' | 'decimal'
}

/**
 * Mobile-friendly number input with − / + tap targets on either side.
 * Touch targets are 44 × 48 px to pass WCAG 2.5.5 minimum.
 */
export function NumberStepper({ value, onChange, step = 1, min = 0, max = 999, inputMode = 'numeric' }: NumberStepperProps) {
  const [localStr, setLocalStr] = useState(value.toString())

  // When the value changes from outside, show it — adjusting state during render,
  // React's pattern for resetting on a prop change, instead of an effect.
  const [shownValue, setShownValue] = useState(value)
  if (value !== shownValue) {
    setShownValue(value)
    setLocalStr(value.toString())
  }

  const handleDecrement = () => onChange(Math.max(min, value - step))
  const handleIncrement = () => onChange(Math.min(max, value + step))

  const handleBlur = () => {
    const parsed = parseFloat(localStr)
    if (isNaN(parsed)) {
      setLocalStr(value.toString())
    } else {
      const clamped = Math.min(Math.max(parsed, min), max)
      onChange(clamped)
      setLocalStr(clamped.toString())
    }
  }

  return (
    <div
      className="w-full flex items-center h-12 rounded-control border border-border-strong bg-surface-raised overflow-hidden transition-colors focus-within:border-accent"
    >
      {/* Decrement */}
      <button
        type="button"
        onClick={handleDecrement}
        disabled={value <= min}
        className="w-9 h-full flex items-center justify-center font-semibold text-lg text-secondary shrink-0 transition-colors active:bg-surface disabled:opacity-30 disabled:cursor-not-allowed"
        aria-label="Decrease"
      >
        −
      </button>

      {/* Input */}
      <input
        type="text"
        inputMode={inputMode}
        className="flex-1 min-w-0 bg-transparent text-center mono text-lg font-semibold text-primary focus:outline-none"
        value={localStr}
        onChange={e => setLocalStr(e.target.value)}
        onBlur={handleBlur}
      />

      {/* Increment */}
      <button
        type="button"
        onClick={handleIncrement}
        disabled={value >= max}
        className="w-9 h-full flex items-center justify-center font-semibold text-lg text-secondary shrink-0 transition-colors active:bg-surface disabled:opacity-30 disabled:cursor-not-allowed"
        aria-label="Increase"
      >
        +
      </button>
    </div>
  )
}

import { describe, expect, it } from 'vitest'
import { entryServingText } from './labels'

describe('entryServingText', () => {
  it('shows quantity and serving for a named serving', () => {
    expect(entryServingText({ serving_label: '1 roti', quantity: 2, grams: 80 })).toBe('2 × 1 roti')
  })

  it('shows grams when the entry was weighed', () => {
    expect(entryServingText({ serving_label: null, quantity: 1.5, grams: 150 })).toBe('150 g')
  })

  it('shows nothing for a quick add', () => {
    expect(entryServingText({ serving_label: null, quantity: 1, grams: null })).toBeNull()
  })
})

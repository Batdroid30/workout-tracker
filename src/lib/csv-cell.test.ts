import { describe, it, expect } from 'vitest'
import { toCsvTextCell } from './csv-cell'

describe('toCsvTextCell', () => {
  it('quotes text and doubles any quotes inside it', () => {
    expect(toCsvTextCell('Push "A"')).toBe('"Push ""A"""')
  })

  // Spreadsheets run a cell starting with = + - @ (or tab / CR) as a formula.
  it.each(['=HYPERLINK("x")', '+1', '-2', '@SUM(A1)', '\tTab', '\rReturn'])(
    'makes %j plain text by prefixing an apostrophe',
    text => {
      expect(toCsvTextCell(text).startsWith(`"'`)).toBe(true)
    },
  )

  it('leaves ordinary names unchanged apart from quoting', () => {
    expect(toCsvTextCell('Bench Press')).toBe('"Bench Press"')
  })
})

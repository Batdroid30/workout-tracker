import { describe, expect, it } from 'vitest'
import { firstValidCode } from './barcode-reader'

describe('firstValidCode', () => {
  it('returns the first read that is a real barcode, normalised', () => {
    expect(firstValidCode(['abc', '036000291452', '8906116953181'])).toBe('0036000291452')
  })

  it('ignores short reads, which from a camera are partial codes with no check digit', () => {
    expect(firstValidCode(['123456', '1234567'])).toBeNull()
    expect(firstValidCode(['123456', '8906116953181'])).toBe('8906116953181')
  })

  it('returns null when nothing usable was read', () => {
    expect(firstValidCode([])).toBeNull()
    expect(firstValidCode(['8906116953182'])).toBeNull()
  })
})

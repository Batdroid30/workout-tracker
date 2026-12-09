import { describe, expect, it } from 'vitest'
import { BAD_BARCODE_MESSAGE, BarcodeSchema, normalizeBarcode } from './barcode'

describe('normalizeBarcode', () => {
  it('maps UPC-A to EAN-13 with a leading 0', () => {
    expect(normalizeBarcode('036000291452')).toBe('0036000291452')
  })

  it('keeps a valid EAN-13', () => {
    expect(normalizeBarcode('8906116953181')).toBe('8906116953181')
  })

  it('expands UPC-E to the same EAN-13 as its UPC-A', () => {
    expect(normalizeBarcode('04252614')).toBe('0042100005264')
    expect(normalizeBarcode('04252614')).toBe(normalizeBarcode('042100005264'))
  })

  it('expands a bare 6-digit UPC-E body', () => {
    expect(normalizeBarcode('425261')).toBe('0042100005264')
  })

  it('keeps EAN-8', () => {
    expect(normalizeBarcode('96385074')).toBe('96385074')
  })

  it('cuts a GTIN-14 with a leading 0 to EAN-13', () => {
    expect(normalizeBarcode('08906116953181')).toBe('8906116953181')
  })

  it('rejects a bad check digit', () => {
    expect(normalizeBarcode('8906116953182')).toBeNull()
  })

  it('rejects letters and wrong lengths', () => {
    expect(normalizeBarcode('89061169531a')).toBeNull()
    expect(normalizeBarcode('12345')).toBeNull()
    expect(normalizeBarcode('123456789012345')).toBeNull()
  })
})

describe('BarcodeSchema', () => {
  it('strips spaces before normalising', () => {
    expect(BarcodeSchema.parse(' 8906 1169 5318 1 ')).toBe('8906116953181')
  })

  it('reports a misread in plain words', () => {
    expect(BAD_BARCODE_MESSAGE).toBe('That barcode didn\'t read right. Try again.')
    expect(BarcodeSchema.safeParse('8906116953182').error?.issues[0]?.message).toBe(BAD_BARCODE_MESSAGE)
  })
})

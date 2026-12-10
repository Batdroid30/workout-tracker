import { afterEach, describe, expect, it, vi } from 'vitest'
import { OffLookupError } from '@/lib/errors'
import { fetchOffProduct, toOffResult } from './open-food-facts'

function product(overrides: Record<string, unknown> = {}, nutriments: Record<string, unknown> = {}) {
  return {
    status: 1,
    product: {
      product_name: 'Whey',
      brands: 'MuscleBlaze',
      nutriments: { 'energy-kcal_100g': 391.6, proteins_100g: 70, carbohydrates_100g: 9.5, fat_100g: 5.2, ...nutriments },
      ...overrides,
    },
  }
}

describe('toOffResult', () => {
  it('treats status 0 as not found', () => {
    expect(toOffResult({ status: 0 })).toEqual({ kind: 'notFound' })
  })

  it('builds the name from brand and product, without doubling the brand', () => {
    expect(toOffResult(product())).toMatchObject({ kind: 'found', draft: { name: 'MuscleBlaze Whey' } })
    expect(toOffResult(product({ product_name: 'MuscleBlaze Raw Whey' }))).toMatchObject({ draft: { name: 'MuscleBlaze Raw Whey' } })
  })

  it('trims long names to 80 characters', () => {
    const result = toOffResult(product({ product_name: 'x'.repeat(120) }))
    expect(result.kind === 'found' && result.draft.name.length).toBe(80)
  })

  it('falls back to kJ when kcal is missing', () => {
    const result = toOffResult(product({}, { 'energy-kcal_100g': undefined, 'energy-kj_100g': 1640 }))
    expect(result.kind === 'found' && result.draft.kcal).toBeCloseTo(391.97, 0)
  })

  it('accepts numbers sent as strings', () => {
    expect(toOffResult(product({}, { proteins_100g: '70' }))).toMatchObject({ draft: { protein_g: 70 } })
  })

  it('defaults a missing macro to 0 and flags it', () => {
    expect(toOffResult(product({}, { carbohydrates_100g: undefined }))).toMatchObject({
      draft: { carbs_g: 0, missing: ['carbs_g'] },
    })
  })

  it('reads null fields as missing instead of failing the lookup', () => {
    const result = toOffResult(product({ serving_size: null, serving_quantity: null }, { fat_100g: null }))
    expect(result).toMatchObject({ kind: 'found', draft: { serving: null, fat_g: 0, missing: ['fat_g'] } })
  })

  it('keeps the values of a product with no name, leaving the name for the lifter', () => {
    const result = toOffResult(product({ product_name: null, brands: undefined }))
    expect(result).toMatchObject({ kind: 'found', draft: { name: '', kcal: 391.6, protein_g: 70 } })
  })

  it('treats a product without energy as not found, keeping its name', () => {
    expect(toOffResult(product({}, { 'energy-kcal_100g': undefined }))).toEqual({ kind: 'notFound', name: 'MuscleBlaze Whey' })
  })

  it('treats impossible values as not found', () => {
    expect(toOffResult(product({}, { 'energy-kcal_100g': 39160 }))).toMatchObject({ kind: 'notFound' })
    expect(toOffResult(product({}, { proteins_100g: 7000 }))).toMatchObject({ kind: 'notFound' })
  })

  it('keeps a sensible serving and drops silly ones', () => {
    expect(toOffResult(product({ serving_quantity: 30, serving_size: '1 scoop (30 g)' }))).toMatchObject({
      draft: { serving: { label: '1 scoop (30 g)', grams: 30 } },
    })
    expect(toOffResult(product({ serving_quantity: 30, serving_size: '1 heaped scoop with water (30 grams)' }))).toMatchObject({
      draft: { serving: { label: '1 heaped scoop with water (30', grams: 30 } },
    })
    for (const serving_quantity of [0, 2000, undefined]) {
      expect(toOffResult(product({ serving_quantity, serving_size: '1 tub' }))).toMatchObject({ draft: { serving: null } })
    }
  })
})

describe('fetchOffProduct', () => {
  afterEach(() => vi.unstubAllGlobals())

  function stubFetch(response: Response | Error) {
    const fetchMock = vi.fn(() => (response instanceof Error ? Promise.reject(response) : Promise.resolve(response)))
    vi.stubGlobal('fetch', fetchMock)
    return fetchMock
  }

  it('asks for the product fields with our User-Agent', async () => {
    const fetchMock = stubFetch(new Response(JSON.stringify(product())))
    await expect(fetchOffProduct('8906116953181')).resolves.toMatchObject({ kind: 'found' })
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('https://world.openfoodfacts.org/api/v2/product/8906116953181?fields=product_name,brands,nutriments,serving_size,serving_quantity')
    expect(new Headers(init.headers).get('User-Agent')).toMatch(/^Lifts\/1\.0/)
  })

  it('reads the body of a 404 as not found', async () => {
    stubFetch(new Response(JSON.stringify({ status: 0 }), { status: 404 }))
    await expect(fetchOffProduct('0000000000000')).resolves.toEqual({ kind: 'notFound' })
  })

  it('throws OffLookupError when the service is down', async () => {
    stubFetch(new Response('down', { status: 503 }))
    await expect(fetchOffProduct('8906116953181')).rejects.toBeInstanceOf(OffLookupError)
  })

  it('throws OffLookupError when the request fails or times out', async () => {
    stubFetch(new DOMException('timed out', 'TimeoutError'))
    await expect(fetchOffProduct('8906116953181')).rejects.toBeInstanceOf(OffLookupError)
  })
})

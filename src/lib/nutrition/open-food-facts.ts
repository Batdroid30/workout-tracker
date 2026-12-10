// Server-only: Open Food Facts asks for a custom User-Agent, which browsers can't send.
import { z } from 'zod'
import { OffLookupError } from '@/lib/errors'

const OFF_PRODUCT_URL = 'https://world.openfoodfacts.org/api/v2/product'
const OFF_FIELDS = 'product_name,brands,nutriments,serving_size,serving_quantity'
const TIMEOUT_MS = 6000
const KJ_PER_KCAL = 4.184
const MAX_NAME_LENGTH = 80
const MAX_SERVING_LABEL_LENGTH = 30
const MAX_SERVING_GRAMS = 500
// Same ceilings as the create-food schema, so a draft always saves.
const MAX_KCAL_PER_100G = 10000
const MAX_MACRO_PER_100G = 1000

export interface OffDraft {
  name: string
  kcal: number
  protein_g: number
  carbs_g: number
  fat_g: number
  serving: { label: string; grams: number } | null
  missing: ('carbs_g' | 'fat_g')[]
}

export type OffResult = { kind: 'found'; draft: OffDraft } | { kind: 'notFound'; name?: string }

// OFF sends numbers as numbers or numeric strings, depending on who entered the product,
// and null for a field someone cleared: that reads as missing, never as a failed lookup.
const OffNumber = z.union([z.number(), z.string()]).nullish()
  .transform(value => (value === undefined || value === null || value === '' ? undefined : Number(value)))
  .transform(value => (value !== undefined && Number.isFinite(value) ? value : undefined))

const OffResponseSchema = z.object({
  status: z.number(),
  product: z.object({
    product_name: z.string().nullish(),
    brands: z.string().nullish(),
    serving_size: z.string().nullish(),
    serving_quantity: OffNumber,
    nutriments: z.object({
      'energy-kcal_100g': OffNumber,
      'energy-kj_100g': OffNumber,
      proteins_100g: OffNumber,
      carbohydrates_100g: OffNumber,
      fat_100g: OffNumber,
    }).nullish(),
  }).nullish(),
})

type OffProduct = NonNullable<z.infer<typeof OffResponseSchema>['product']>

function productName({ brands, product_name }: OffProduct): string | undefined {
  const brand = brands?.split(',')[0]?.trim() ?? ''
  const name = product_name?.trim() ?? ''
  const full = name.toLowerCase().startsWith(brand.toLowerCase()) ? name : `${brand} ${name}`.trim()
  return full ? full.slice(0, MAX_NAME_LENGTH).trim() : undefined
}

function servingFor({ serving_quantity, serving_size }: OffProduct): OffDraft['serving'] {
  const label = serving_size?.trim().slice(0, MAX_SERVING_LABEL_LENGTH).trim()
  if (!label || serving_quantity === undefined) return null
  if (serving_quantity < 1 || serving_quantity > MAX_SERVING_GRAMS) return null
  return { label, grams: serving_quantity }
}

function kcalFor(nutriments: OffProduct['nutriments']): number | undefined {
  const kcal = nutriments?.['energy-kcal_100g']
  if (kcal !== undefined) return kcal
  const kj = nutriments?.['energy-kj_100g']
  return kj === undefined ? undefined : Math.round((kj / KJ_PER_KCAL) * 10) / 10
}

function draftFor(product: OffProduct, name: string): OffDraft | null {
  const nutriments = product.nutriments
  const kcal = kcalFor(nutriments)
  const protein = nutriments?.proteins_100g
  const carbs = nutriments?.carbohydrates_100g
  const fat = nutriments?.fat_100g
  if (kcal === undefined || protein === undefined) return null
  const macros = [protein, carbs ?? 0, fat ?? 0]
  if (kcal < 0 || kcal > MAX_KCAL_PER_100G || macros.some(value => value < 0 || value > MAX_MACRO_PER_100G)) return null
  const missing: OffDraft['missing'] = []
  if (carbs === undefined) missing.push('carbs_g')
  if (fat === undefined) missing.push('fat_g')
  return { name, kcal, protein_g: protein, carbs_g: carbs ?? 0, fat_g: fat ?? 0, serving: servingFor(product), missing }
}

// A product with values but no name still prefills them: the lifter only types the name.
// One without usable values counts as not found, keeping its name so only the numbers are typed.
export function toOffResult(json: unknown): OffResult {
  const parsed = OffResponseSchema.safeParse(json)
  if (!parsed.success) throw new OffLookupError('Unexpected Open Food Facts response', parsed.error)
  const { status, product } = parsed.data
  if (status !== 1 || !product) return { kind: 'notFound' }
  const name = productName(product)
  const draft = draftFor(product, name ?? '')
  if (draft) return { kind: 'found', draft }
  return name ? { kind: 'notFound', name } : { kind: 'notFound' }
}

function userAgent(): string {
  const contact = process.env.OFF_CONTACT
  return contact ? `Lifts/1.0 (${contact})` : 'Lifts/1.0'
}

// OFF answers an unknown barcode with 404 and a JSON body saying status 0.
export async function fetchOffProduct(code: string): Promise<OffResult> {
  let response: Response
  try {
    response = await fetch(`${OFF_PRODUCT_URL}/${code}?fields=${OFF_FIELDS}`, {
      headers: { 'User-Agent': userAgent() },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (error: unknown) {
    throw new OffLookupError('Open Food Facts request failed', error)
  }
  if (!response.ok && response.status !== 404) {
    throw new OffLookupError(`Open Food Facts returned ${response.status}`)
  }
  const json: unknown = await response.json().catch(() => null)
  return toOffResult(json)
}

import { z } from 'zod'
import type { Food } from '@/types/nutrition'
import type { OffDraft } from './open-food-facts'

export type BarcodeLookup =
  | { kind: 'own'; food: Food }
  | { kind: 'off'; barcode: string; draft: OffDraft }
  | { kind: 'notFound'; barcode: string; name?: string }

export const BAD_BARCODE_MESSAGE = 'That barcode didn\'t read right. Try again.'
export const DUPLICATE_BARCODE_MESSAGE = 'You already have a food with this barcode.'

// GS1 mod-10: weights 3,1,3,… from the digit next to the check digit, moving left.
function checkDigit(payload: string): number {
  let sum = 0
  for (let index = 0; index < payload.length; index++) {
    const weight = (payload.length - index) % 2 === 1 ? 3 : 1
    sum += Number(payload[index]) * weight
  }
  return (10 - (sum % 10)) % 10
}

function hasValidCheckDigit(code: string): boolean {
  return checkDigit(code.slice(0, -1)) === Number(code.at(-1))
}

// UPC-E drops zeros from a UPC-A code; the last digit of the 6-digit body says where they went.
function expandUpcEBody(numberSystem: string, body: string): string {
  const [d1, d2, d3, d4, d5, d6] = body
  const middle = {
    '0': `${d1}${d2}${d6}0000${d3}${d4}${d5}`,
    '1': `${d1}${d2}${d6}0000${d3}${d4}${d5}`,
    '2': `${d1}${d2}${d6}0000${d3}${d4}${d5}`,
    '3': `${d1}${d2}${d3}00000${d4}${d5}`,
    '4': `${d1}${d2}${d3}${d4}00000${d5}`,
  }[d6] ?? `${d1}${d2}${d3}${d4}${d5}0000${d6}`
  const payload = `${numberSystem}${middle}`
  return `${payload}${checkDigit(payload)}`
}

// Takes a UPC-E code without or with its number system and check digit; returns EAN-13.
function upcEToEan13(code: string): string | null {
  const numberSystem = code.length === 6 ? '0' : code[0]
  if (numberSystem !== '0' && numberSystem !== '1') return null
  const body = code.length === 6 ? code : code.slice(1, 7)
  const upcA = expandUpcEBody(numberSystem, body)
  if (code.length === 8 && upcA.at(-1) !== code.at(-1)) return null
  return `0${upcA}`
}

// One form per pack, so a UPC-A read and an EAN-13 read of the same tub find the same food.
export function normalizeBarcode(raw: string): string | null {
  if (!/^\d+$/.test(raw)) return null
  if (raw.length === 6 || raw.length === 7) return upcEToEan13(raw)
  if (raw.length === 8) return hasValidCheckDigit(raw) ? raw : upcEToEan13(raw)
  if (![12, 13, 14].includes(raw.length) || !hasValidCheckDigit(raw)) return null
  if (raw.length === 12) return `0${raw}`
  if (raw.length === 14 && raw.startsWith('0')) return raw.slice(1)
  return raw
}

export const BarcodeSchema = z.string().transform((value, ctx) => {
  const normalized = normalizeBarcode(value.replace(/\s+/g, ''))
  if (normalized === null) {
    ctx.addIssue({ code: 'custom', message: BAD_BARCODE_MESSAGE })
    return z.NEVER
  }
  return normalized
})

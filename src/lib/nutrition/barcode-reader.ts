import type { BarcodeDetector as PonyfillDetector, BarcodeFormat } from 'barcode-detector/ponyfill'
import { normalizeBarcode } from './barcode'

// Retail barcodes only: QR codes and the like never name a product.
export const SCAN_FORMATS: BarcodeFormat[] = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'itf']

// Copied there by scripts/copy-zxing-wasm.mjs, so no CDN is involved.
const WASM_DIRECTORY = '/zxing/'

// One shared object: zxing-wasm keeps its compiled module only while the overrides are the same object.
const ZXING_OVERRIDES = {
  locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? `${WASM_DIRECTORY}${path}` : `${prefix}${path}`),
}

// A camera read is a whole printed code (EAN-8, UPC-A, EAN-13 or GTIN-14). Shorter reads are
// partial ITF reads with no check digit, so only the typed path accepts 6- or 7-digit UPC-E.
const CAMERA_CODE_LENGTHS = new Set([8, 12, 13, 14])

type DetectorConstructor = typeof PonyfillDetector

export interface BarcodeReader {
  detect: (source: HTMLVideoElement) => Promise<string[]>
}

function isDetectorConstructor(value: unknown): value is DetectorConstructor {
  return typeof value === 'function' && 'getSupportedFormats' in value
}

// Chrome on Android has a native reader; Safari, iOS browsers, Firefox and desktop Windows don't.
async function nativeDetector(): Promise<DetectorConstructor | null> {
  const native: unknown = Reflect.get(globalThis, 'BarcodeDetector')
  if (!isDetectorConstructor(native)) return null
  const formats: readonly string[] = await native.getSupportedFormats().catch((): string[] => [])
  return formats.includes('ean_13') ? native : null
}

// Loaded only where the native reader is missing, so Android never downloads it. The wasm is
// fetched here, during "Getting the scanner ready", so a failed download shows as a failure
// instead of a camera that silently never reads.
async function ponyfillDetector(): Promise<DetectorConstructor> {
  const { BarcodeDetector, prepareZXingModule } = await import('barcode-detector/ponyfill')
  await prepareZXingModule({ overrides: ZXING_OVERRIDES, fireImmediately: true })
  return BarcodeDetector
}

export async function createBarcodeReader(): Promise<BarcodeReader> {
  const Detector = (await nativeDetector()) ?? (await ponyfillDetector())
  const detector = new Detector({ formats: SCAN_FORMATS })
  return {
    detect: async source => (await detector.detect(source)).map(barcode => barcode.rawValue),
  }
}

export function firstValidCode(rawValues: string[]): string | null {
  for (const rawValue of rawValues) {
    const digits = rawValue.trim()
    if (!CAMERA_CODE_LENGTHS.has(digits.length)) continue
    const code = normalizeBarcode(digits)
    if (code) return code
  }
  return null
}

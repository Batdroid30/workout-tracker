import type { BarcodeDetector as PonyfillDetector, BarcodeFormat } from 'barcode-detector/ponyfill'
import { normalizeBarcode } from './barcode'

// Retail barcodes only: QR codes and the like never name a product.
export const SCAN_FORMATS: BarcodeFormat[] = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'itf']

// Copied there by scripts/copy-zxing-wasm.mjs, so no CDN is involved.
const WASM_DIRECTORY = '/zxing/'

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

// Loaded only where the native reader is missing, so Android never downloads it.
async function ponyfillDetector(): Promise<DetectorConstructor> {
  const { BarcodeDetector, setZXingModuleOverrides } = await import('barcode-detector/ponyfill')
  setZXingModuleOverrides({
    locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? `${WASM_DIRECTORY}${path}` : `${prefix}${path}`),
  })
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
    const code = normalizeBarcode(rawValue.trim())
    if (code) return code
  }
  return null
}

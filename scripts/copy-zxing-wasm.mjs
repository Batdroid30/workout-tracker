// Serves the barcode reader's wasm from our own origin instead of the library's default CDN,
// so scanning doesn't depend on, or report to, a third-party server. Runs after install and before build.
import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const source = join(root, 'node_modules', 'zxing-wasm', 'dist', 'reader', 'zxing_reader.wasm')
const target = join(root, 'public', 'zxing', 'zxing_reader.wasm')

mkdirSync(dirname(target), { recursive: true })
copyFileSync(source, target)
console.log(`Copied barcode reader to ${target}`)

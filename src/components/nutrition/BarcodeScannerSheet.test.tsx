import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import type { ReactNode } from 'react'

// The real sheet waits for hydration before portalling, so static markup would be empty.
vi.mock('@/components/ui/BottomSheet', () => ({
  BottomSheet: ({ title, children }: { title?: string; children: ReactNode }) => (
    <div>
      {title}
      {children}
    </div>
  ),
}))
vi.mock('@/hooks/useBarcodeScanner', () => ({
  useBarcodeScanner: () => ({ attachVideo: vi.fn(), status: 'idle', start: vi.fn(), stop: vi.fn() }),
}))

import { BarcodeScannerSheet } from './BarcodeScannerSheet'

describe('BarcodeScannerSheet', () => {
  it('waits for a tap before starting the camera, and offers typing instead', () => {
    const markup = renderToStaticMarkup(<BarcodeScannerSheet onCode={vi.fn()} onClose={vi.fn()} />)
    expect(markup).toContain('Scan barcode')
    expect(markup).toContain('Start camera')
    expect(markup).toContain('Type the barcode instead')
    expect(markup).toMatch(/<video[^>]*playsinline/i)
    expect(markup).toMatch(/<video[^>]*muted/i)
  })

  it('shows the lookup in progress instead of offering another scan', () => {
    const markup = renderToStaticMarkup(<BarcodeScannerSheet isLookingUp onCode={vi.fn()} onClose={vi.fn()} />)
    expect(markup).toContain('Looking it up…')
    expect(markup).not.toContain('Start camera')
  })
})

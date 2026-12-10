import { describe, expect, it, vi } from 'vitest'
import { stopStream } from './useBarcodeScanner'

describe('stopStream', () => {
  it('stops every camera track so the camera light goes off', () => {
    const tracks = [{ stop: vi.fn() }, { stop: vi.fn() }]
    const stream = { getTracks: () => tracks }
    stopStream(stream)
    for (const track of tracks) expect(track.stop).toHaveBeenCalledOnce()
  })

  it('does nothing without a stream', () => {
    expect(() => stopStream(null)).not.toThrow()
  })
})

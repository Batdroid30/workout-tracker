'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createBarcodeReader, firstValidCode, type BarcodeReader } from '@/lib/nutrition/barcode-reader'

export type ScannerStatus = 'idle' | 'loading' | 'scanning' | 'denied' | 'unavailable' | 'failed'

export interface BarcodeScanner {
  // A callback ref for the <video>, so render never reads a ref.
  attachVideo: (video: HTMLVideoElement | null) => void
  status: ScannerStatus
  start: () => Promise<void>
  stop: () => void
}

interface StreamLike {
  getTracks: () => { stop: () => void }[]
}

// About ten reads a second: quick to catch a code, light on an older phone's battery.
const SCAN_INTERVAL_MS = 100
// About a second of reads that all throw means the reader is broken, not just a blurry frame.
const MAX_FAILED_READS = 10
const HAVE_CURRENT_DATA = 2

export function stopStream(stream: StreamLike | null): void {
  stream?.getTracks().forEach(track => track.stop())
}

function statusForCameraError(error: unknown): ScannerStatus {
  const name = error instanceof Error ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'denied'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'unavailable'
  return 'failed'
}

function wait(milliseconds: number): Promise<void> {
  return new Promise(resolve => window.setTimeout(resolve, milliseconds))
}

async function readFrame(reader: BarcodeReader, video: HTMLVideoElement): Promise<string | null> {
  if (video.readyState < HAVE_CURRENT_DATA) return null
  return firstValidCode(await reader.detect(video))
}

// The camera starts only from a tap (`start`), which iPhones require, and always stops on
// close, unmount or when the app goes to the background, so the camera light never stays on.
export function useBarcodeScanner(onCode: (code: string) => void): BarcodeScanner {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  // Each start gets a run number; stop() bumps it, so an old loop notices and exits.
  const runRef = useRef(0)
  const onCodeRef = useRef(onCode)
  const [status, setStatus] = useState<ScannerStatus>('idle')

  useEffect(() => { onCodeRef.current = onCode })

  const attachVideo = useCallback((video: HTMLVideoElement | null) => { videoRef.current = video }, [])

  const stop = useCallback(() => {
    runRef.current += 1
    stopStream(streamRef.current)
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    setStatus('idle')
  }, [])

  // One read at a time: the first valid code stops the camera, then is reported exactly once.
  const scanUntilFound = useCallback(async (reader: BarcodeReader, run: number) => {
    let failedReads = 0
    while (runRef.current === run) {
      await wait(SCAN_INTERVAL_MS)
      const video = videoRef.current
      if (!video || runRef.current !== run) return
      const code = await readFrame(reader, video).then(
        read => { failedReads = 0; return read },
        () => { failedReads += 1; return null },
      )
      if (runRef.current !== run) return
      if (code) {
        stop()
        return onCodeRef.current(code)
      }
      if (failedReads >= MAX_FAILED_READS) {
        stop()
        return setStatus('failed')
      }
    }
  }, [stop])

  const start = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) return setStatus('unavailable')
    const run = ++runRef.current
    setStatus('loading')
    // Both begin inside the tap, so iOS still treats the camera request as user-initiated.
    const streamPromise = navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
    try {
      const [reader, stream] = await Promise.all([createBarcodeReader(), streamPromise])
      if (runRef.current !== run || !videoRef.current) return stopStream(stream)
      streamRef.current = stream
      videoRef.current.srcObject = stream
      await videoRef.current.play()
      setStatus('scanning')
      void scanUntilFound(reader, run)
    } catch (error: unknown) {
      // If the reader failed first, the camera may still be starting: stop it once it arrives.
      streamPromise.then(stopStream, () => {})
      if (runRef.current !== run) return
      stop()
      setStatus(statusForCameraError(error))
    }
  }, [scanUntilFound, stop])

  useEffect(() => {
    const stopWhenHidden = () => { if (document.visibilityState === 'hidden') stop() }
    document.addEventListener('visibilitychange', stopWhenHidden)
    return () => {
      document.removeEventListener('visibilitychange', stopWhenHidden)
      stop()
    }
  }, [stop])

  return { attachVideo, status, start, stop }
}

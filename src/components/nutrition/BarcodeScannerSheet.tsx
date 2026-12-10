'use client'

import { useState, type FormEvent } from 'react'
import { Camera } from 'lucide-react'
import { BottomSheet, Button } from '@/components/ui'
import { useBarcodeScanner, type BarcodeScanner, type ScannerStatus } from '@/hooks/useBarcodeScanner'
import { BAD_BARCODE_MESSAGE, BarcodeSchema } from '@/lib/nutrition/barcode'
import { FormField } from './FormField'

interface BarcodeScannerSheetProps {
  onCode: (code: string) => void
  onClose: () => void
  // True while the parent looks the code up, so a second scan can't start a second lookup.
  isLookingUp?: boolean
}

const STATUS_MESSAGES: Partial<Record<ScannerStatus, string>> = {
  loading: 'Getting the scanner ready…',
  denied: 'Camera access is off. Allow it in your browser settings, or type the barcode.',
  unavailable: 'No camera found. Type the barcode instead.',
  failed: 'Couldn\'t start the scanner. Try again or type the barcode.',
}

const CAN_START: ScannerStatus[] = ['idle', 'failed', 'denied']

// The video stays mounted so the hook has somewhere to attach the stream once the lifter taps.
type CameraViewProps = Pick<BarcodeScanner, 'attachVideo' | 'status' | 'start'> & { isLookingUp: boolean }

function CameraView({ attachVideo, status, start, isLookingUp }: CameraViewProps) {
  const message = isLookingUp ? 'Looking it up…' : STATUS_MESSAGES[status]
  return (
    <div className="relative aspect-[4/3] overflow-hidden rounded-card bg-surface-raised">
      <video ref={attachVideo} className="h-full w-full object-cover" playsInline muted aria-hidden="true" />
      {status === 'scanning' && (
        <div className="pointer-events-none absolute inset-x-8 top-1/2 h-24 -translate-y-1/2 rounded-lg border-2 border-accent" />
      )}
      {status !== 'scanning' && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
          {message && <p className="t-body-sm text-secondary" role="status">{message}</p>}
          {!isLookingUp && CAN_START.includes(status) && (
            <Button variant="secondary" leadingIcon={<Camera className="h-4 w-4" aria-hidden="true" />} onClick={() => { void start() }}>
              Start camera
            </Button>
          )}
        </div>
      )}
    </div>
  )
}

function TypedBarcode({ onCode, isLookingUp }: { onCode: (code: string) => void; isLookingUp: boolean }) {
  const [text, setText] = useState('')
  const [hasBadCode, setHasBadCode] = useState(false)

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const parsed = BarcodeSchema.safeParse(text)
    setHasBadCode(!parsed.success)
    if (parsed.success) onCode(parsed.data)
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <FormField
        label="Barcode"
        inputMode="numeric"
        autoComplete="off"
        placeholder="The digits under the bars"
        value={text}
        onChange={event => { setText(event.target.value); setHasBadCode(false) }}
      />
      {hasBadCode && <p className="t-caption text-negative" role="alert">{BAD_BARCODE_MESSAGE}</p>}
      <Button type="submit" loading={isLookingUp} disabled={text.trim() === ''}>Look up</Button>
    </form>
  )
}

export function BarcodeScannerSheet({ onCode, onClose, isLookingUp = false }: BarcodeScannerSheetProps) {
  const { attachVideo, status, start, stop } = useBarcodeScanner(onCode)
  const [isTyping, setIsTyping] = useState(false)

  return (
    <BottomSheet isOpen onClose={() => { stop(); onClose() }} title="Scan barcode">
      <div className="space-y-4">
        <CameraView attachVideo={attachVideo} status={status} start={start} isLookingUp={isLookingUp} />
        {isTyping
          ? <TypedBarcode isLookingUp={isLookingUp} onCode={code => { stop(); onCode(code) }} />
          : <Button variant="ghost" onClick={() => setIsTyping(true)}>Type the barcode instead</Button>}
      </div>
    </BottomSheet>
  )
}

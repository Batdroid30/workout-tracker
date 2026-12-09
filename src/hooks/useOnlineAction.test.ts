import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// The suite runs in node with no DOM renderer, so React's hooks are swapped for a
// minimal slot store: state survives between "renders" the way it would in React.
const hookSlots = vi.hoisted(() => ({ values: [] as unknown[], index: 0 }))

vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react')>()
  function nextSlot<T>(create: () => T): number {
    const slot = hookSlots.index++
    if (!(slot in hookSlots.values)) hookSlots.values[slot] = create()
    return slot
  }
  return {
    ...actual,
    useState: <T,>(initial: T) => {
      const slot = nextSlot(() => initial)
      const setValue = (next: T) => { hookSlots.values[slot] = next }
      return [hookSlots.values[slot], setValue]
    },
    useRef: <T,>(initial: T) => hookSlots.values[nextSlot(() => ({ current: initial }))],
    useCallback: <T,>(callback: T) => callback,
  }
})

import { useOnlineAction, OFFLINE_MESSAGE } from './useOnlineAction'

// Each call is one render against the slot store above, which stands in for React.
function renderOnlineAction(onError?: (message: string) => void) {
  hookSlots.index = 0
  // eslint-disable-next-line react-hooks/rules-of-hooks -- React's hooks are mocked here, so no component is needed
  return useOnlineAction({ onError })
}

beforeEach(() => {
  hookSlots.values = []
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('useOnlineAction', () => {
  it('refuses offline', async () => {
    vi.stubGlobal('navigator', { onLine: false })
    const action = vi.fn(async () => undefined)

    const succeeded = await renderOnlineAction().run(action)

    expect(succeeded).toBe(false)
    expect(renderOnlineAction().error).toBe(OFFLINE_MESSAGE)
    expect(action).not.toHaveBeenCalled()
  })

  it('ignores a second call while one is in flight', async () => {
    vi.stubGlobal('navigator', { onLine: true })
    let finish: () => void = () => {}
    const action = vi.fn(() => new Promise<void>(resolve => { finish = resolve }))
    const { run } = renderOnlineAction()

    const first = run(action)
    const second = await run(action)
    finish()

    expect(second).toBe(false)
    expect(await first).toBe(true)
    expect(action).toHaveBeenCalledTimes(1)
  })

  it('treats a failed action result as an error', async () => {
    vi.stubGlobal('navigator', { onLine: true })

    const succeeded = await renderOnlineAction().run(async () => ({ success: false, error: 'That food is no longer available.' }))

    expect(succeeded).toBe(false)
    expect(renderOnlineAction().error).toBe('That food is no longer available.')
  })

  it('reports a thrown error and clears it on request', async () => {
    vi.stubGlobal('navigator', { onLine: true })

    await renderOnlineAction().run(async () => { throw new Error('Network down') })
    expect(renderOnlineAction().error).toBe('Network down')

    renderOnlineAction().clearError()
    expect(renderOnlineAction().error).toBeNull()
  })

  it('passes every failure to onError, the offline copy verbatim', async () => {
    const onError = vi.fn()
    vi.stubGlobal('navigator', { onLine: false })
    await renderOnlineAction(onError).run(async () => undefined)
    vi.stubGlobal('navigator', { onLine: true })
    await renderOnlineAction(onError).run(async () => ({ success: false, error: "Couldn't save that. Try again." }))

    expect(onError.mock.calls).toEqual([[OFFLINE_MESSAGE], ["Couldn't save that. Try again."]])
  })

  it('resolves true for a successful action result', async () => {
    vi.stubGlobal('navigator', { onLine: true })

    expect(await renderOnlineAction().run(async () => ({ success: true, data: 'meal-id' }))).toBe(true)
    expect(renderOnlineAction().isPending).toBe(false)
  })
})

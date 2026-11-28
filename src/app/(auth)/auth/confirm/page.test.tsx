import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

const mocks = vi.hoisted(() => ({ redirect: vi.fn((path: string) => { throw new Error(`REDIRECT ${path}`) }) }))

vi.mock('next/navigation', () => ({ redirect: mocks.redirect }))
vi.mock('./actions', () => ({ confirmResetLink: vi.fn() }))

import ConfirmResetPage from './page'
import { BAD_LINK_PATH } from './confirm-email-link'

async function renderWith(query: Record<string, string>) {
  return renderToStaticMarkup(await ConfirmResetPage({ searchParams: Promise.resolve(query) }))
}

describe('ConfirmResetPage', () => {
  it('asks for a tap before using the link, carrying the token in the form', async () => {
    const markup = await renderWith({ token_hash: 'abc123', type: 'recovery' })
    expect(markup).toContain('Reset my password')
    expect(markup).toMatch(/<input[^>]*name="token_hash"[^>]*value="abc123"/)
    expect(markup).toMatch(/<input[^>]*name="type"[^>]*value="recovery"/)
  })

  it('sends a broken link straight back to request a new one', async () => {
    await expect(renderWith({ type: 'recovery' })).rejects.toThrow(`REDIRECT ${BAD_LINK_PATH}`)
  })
})

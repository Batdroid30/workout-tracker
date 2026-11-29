import { describe, it, expect } from 'vitest'
import { trustedSiteOrigin } from './site-url'

describe('trustedSiteOrigin', () => {
  it('uses the configured site URL first, without a trailing slash', () => {
    expect(trustedSiteOrigin({ NEXT_PUBLIC_SITE_URL: 'https://lifts.app/', VERCEL_ENV: 'production' }, 'https://evil.example'))
      .toBe('https://lifts.app')
  })

  it('uses the deployment domain on a Vercel preview', () => {
    expect(trustedSiteOrigin({ VERCEL_ENV: 'preview', VERCEL_URL: 'app-git-x.vercel.app' }, 'https://evil.example'))
      .toBe('https://app-git-x.vercel.app')
  })

  it('uses the production domain in production', () => {
    expect(trustedSiteOrigin({ VERCEL_ENV: 'production', VERCEL_PROJECT_PRODUCTION_URL: 'lifts.vercel.app' }, null))
      .toBe('https://lifts.vercel.app')
  })

  it('trusts the request origin only in local development', () => {
    expect(trustedSiteOrigin({ NODE_ENV: 'development' }, 'http://localhost:3001')).toBe('http://localhost:3001')
    expect(trustedSiteOrigin({ NODE_ENV: 'development' }, null)).toBe('http://localhost:3000')
  })

  it('never builds the address from request headers outside development', () => {
    expect(trustedSiteOrigin({ NODE_ENV: 'production' }, 'https://evil.example')).toBeNull()
  })
})

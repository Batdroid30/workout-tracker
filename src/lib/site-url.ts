// Where links in emails (like password resets) should point. Only trusted,
// server-side settings are used: request headers are caller-controlled, so
// building a reset link from them could send someone's token to another site.

export interface SiteUrlEnv {
  NEXT_PUBLIC_SITE_URL?: string
  VERCEL_ENV?: string
  VERCEL_URL?: string
  VERCEL_PROJECT_PRODUCTION_URL?: string
  NODE_ENV?: string
}

const LOCAL_ORIGIN = 'http://localhost:3000'

/**
 * The site's origin from configuration: NEXT_PUBLIC_SITE_URL, else the Vercel
 * preview or production domain. The request origin is trusted only in local
 * development. Null when nothing trustworthy is configured.
 */
export function trustedSiteOrigin(env: SiteUrlEnv, requestOrigin: string | null): string | null {
  if (env.NEXT_PUBLIC_SITE_URL) return env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '')
  if (env.VERCEL_ENV === 'preview' && env.VERCEL_URL) return `https://${env.VERCEL_URL}`
  if (env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`
  if (env.NODE_ENV === 'development') return requestOrigin ?? LOCAL_ORIGIN
  return null
}

import { expect, test, type Page } from '@playwright/test';

// The test account comes from the environment, never from the repo: these
// tests sign in for real, and a password committed here is public.
//   E2E_EMAIL / E2E_PASSWORD  — an account in a non-production Supabase project
//   E2E_ALLOW_SIGNUP=1        — also run the sign-up test (creates a real user)
const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;

export const MISSING_CREDENTIALS = 'Set E2E_EMAIL and E2E_PASSWORD to a test account to run this suite';

export function e2eCredentials(): { email: string; password: string } | null {
  return email && password ? { email, password } : null;
}

/** Skips every test in the calling file when no test account is configured. */
export function requireTestAccount(): void {
  test.skip(e2eCredentials() === null, MISSING_CREDENTIALS);
}

export async function login(page: Page): Promise<void> {
  const credentials = e2eCredentials();
  if (!credentials) throw new Error(MISSING_CREDENTIALS);
  await page.goto('/login');
  await page.fill('input[name="email"]', credentials.email);
  await page.fill('input[name="password"]', credentials.password);
  await page.click('button[type="submit"]');
  await expect(page).toHaveURL('/dashboard', { timeout: 15000 });
}

export const isSignupAllowed = process.env.E2E_ALLOW_SIGNUP === '1';

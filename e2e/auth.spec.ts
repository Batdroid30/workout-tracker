import { test, expect } from '@playwright/test';
import { e2eCredentials, isSignupAllowed, login, requireTestAccount } from './auth-helpers';

test.describe('Authentication Flow', () => {
  test('should allow a new user to sign up', async ({ page }) => {
    // Creates a real account, so it only runs when explicitly allowed.
    test.skip(!isSignupAllowed, 'Set E2E_ALLOW_SIGNUP=1 to run the sign-up test (it creates a real user)');
    const credentials = e2eCredentials();
    test.skip(credentials === null, 'Set E2E_PASSWORD for the new account');

    await page.goto('/signup');
    await page.fill('input[name="email"]', `test_${Date.now()}@lifts.app`);
    await page.fill('input[name="password"]', credentials!.password);
    await page.fill('input[name="confirmPassword"]', credentials!.password);
    await page.click('button[type="submit"]');

    // After signup, should redirect to dashboard
    await expect(page).toHaveURL('/dashboard', { timeout: 15000 });
  });

  test.describe('with the test account', () => {
    requireTestAccount();

    test('should allow an existing user to log in', async ({ page }) => {
      await login(page);
    });

    test('should allow a user to sign out', async ({ page }) => {
      await login(page);

      // Navigate directly to the Account tab — the tab button calls router.push
      // so going to the URL directly is more reliable in tests
      await page.goto('/profile?tab=account');

      // Wait for the Log Out button to be visible (it's inside the Account tab content)
      const logoutBtn = page.locator('button:has-text("Log Out")');
      await expect(logoutBtn).toBeVisible({ timeout: 10000 });
      await logoutBtn.click();

      // Should redirect to login
      await expect(page).toHaveURL(/\/login/, { timeout: 10000 });
    });
  });
});

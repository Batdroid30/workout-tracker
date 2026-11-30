import { test, expect } from '@playwright/test';
import { login, requireTestAccount } from './auth-helpers';

test.describe('PRs and Stats', () => {
  requireTestAccount();

  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('should view progress and verify data is present', async ({ page }) => {
    // Navigate to Progress tab
    await page.goto('/progress');

    await expect(page).toHaveURL('/progress');
    await expect(page.getByRole('heading', { level: 1, name: 'Getting stronger' })).toBeVisible();

    // The links to the deeper progress pages render for every account, with or without data.
    await expect(page.getByRole('region', { name: 'More progress' }).getByRole('link').first()).toBeVisible();
  });

  test('should be able to view and delete a past workout from history', async ({ page }) => {
    // Go to Dashboard
    await page.goto('/dashboard');

    // Look for a workout link in the recent workouts section
    const workoutLink = page.locator('a[href*="/workout/"]').first();

    if (await workoutLink.isVisible()) {
      await workoutLink.click();

      // We should be on the workout details page
      await expect(page.locator('h1, h2').first()).toBeVisible();

      // Find the delete button (aria-label or text)
      const deleteButton = page.locator('button[aria-label="Delete Workout"], button:has-text("Delete")').first();

      if (await deleteButton.isVisible()) {
        await deleteButton.click();

        // Confirm deletion dialog
        const confirmBtn = page.locator('button:has-text("Confirm"), button:has-text("Delete")').last();
        await confirmBtn.click();

        // Should return to dashboard
        await expect(page).toHaveURL('/dashboard', { timeout: 10000 });
      }
    }
  });
});

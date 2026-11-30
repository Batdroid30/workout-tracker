import { test, expect, Page } from '@playwright/test';
import { login, requireTestAccount } from './auth-helpers';
import { logSingleSetWorkout } from './workout-helpers';

// Regression coverage for the server actions that mutate historical workout
// data (updateHistoricalSetAction, deleteHistoricalExerciseAction).
//
// These actions now perform an explicit ownership lookup before mutating —
// these tests verify the owner-path still works end-to-end. A cross-user
// negative test (User B tries to edit User A's set) requires a second seeded
// account and is intentionally not covered here; if/when a second fixture
// user exists, add it as a separate test that asserts the action throws.

async function openMostRecentWorkout(page: Page) {
  await page.goto('/history');
  const workoutLink = page.locator('a[href*="/workout/"]').first();
  await expect(workoutLink).toBeVisible({ timeout: 10000 });
  await workoutLink.click();
  await expect(page).toHaveURL(/\/workout\/[a-f0-9-]+/, { timeout: 10000 });
}

test.describe('Historical workout mutations (ownership-checked actions)', () => {
  requireTestAccount();

  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('owner can edit a set on their past workout', async ({ page }) => {
    await logSingleSetWorkout(page, '80', '5');
    await openMostRecentWorkout(page);

    // Tapping the set opens the edit modal.
    await page.locator('li span.mono').filter({ hasText: '80 × 5' }).first().click();
    const heading = page.getByRole('heading', { name: 'Edit set' });
    await expect(heading).toBeVisible({ timeout: 5000 });

    await page.locator('input[type="number"]').first().fill('85');
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    await expect(heading).not.toBeVisible({ timeout: 5000 });
    await expect(page.locator('li span.mono').filter({ hasText: '85 × 5' }).first()).toBeVisible({ timeout: 10000 });
  });

  test('owner can delete an exercise from their past workout', async ({ page }) => {
    await logSingleSetWorkout(page, '70', '6');
    await openMostRecentWorkout(page);

    const exerciseLink = page.getByRole('link', { name: 'Squat (Barbell)' });
    await expect(exerciseLink).toBeVisible();

    await page.getByRole('button', { name: 'Remove exercise from this workout' }).first().click();
    await page.getByRole('button', { name: 'Delete', exact: true }).last().click();

    await expect(exerciseLink).not.toBeVisible({ timeout: 10000 });
  });
});

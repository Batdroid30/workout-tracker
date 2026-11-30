import { expect, type Page } from '@playwright/test';

// Starts a blank workout, logs one Squat (Barbell) set, finishes it and lands
// back on the dashboard. Shared by the workout and historical-edit specs.
export async function logSingleSetWorkout(page: Page, weight: string, reps: string) {
  await page.goto('/workout');
  await page.getByRole('button', { name: 'Pick a focus' }).click();
  await page.getByRole('button', { name: 'Or start blank →' }).click();
  await expect(page.getByLabel('Workout title')).toBeVisible({ timeout: 10000 });

  await page.getByRole('button', { name: 'Add exercise' }).click();
  const search = page.getByPlaceholder('Search exercises…');
  await expect(search).toBeVisible({ timeout: 5000 });
  await search.fill('Squat');
  const exerciseButton = page.locator('button').filter({ hasText: 'Squat (Barbell)' }).first();
  await expect(exerciseButton).toBeVisible({ timeout: 10000 });
  await exerciseButton.click();
  await page.getByRole('button', { name: /^Add 1 exercise/ }).click();
  await expect(page.getByRole('button', { name: 'Complete set' }).first()).toBeVisible({ timeout: 10000 });

  const weightInput = page.locator('input[placeholder="0"]').first();
  const repsInput = page.locator('input[placeholder="0"]').nth(1);
  await weightInput.fill(weight);
  await weightInput.press('Tab');
  await repsInput.fill(reps);
  await repsInput.press('Tab');

  await page.getByRole('button', { name: 'Complete set' }).first().click();
  await expect(page.getByRole('button', { name: 'Untick set' }).first()).toBeVisible({ timeout: 5000 });
  await expect(page.locator('[data-col="kg"]').first()).toContainText(weight);
  await expect(page.locator('[data-col="reps"]').first()).toHaveText(reps);

  // The header's Finish opens a sheet whose own Finish button saves the workout.
  await page.getByRole('button', { name: 'Finish', exact: true }).first().click();
  await page.getByRole('button', { name: 'Finish', exact: true }).last().click();
  await expect(page).toHaveURL('/dashboard', { timeout: 15000 });
}

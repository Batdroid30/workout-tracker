import { test, expect, type Page } from '@playwright/test';
import { login, requireTestAccount } from './auth-helpers';

// The card that holds this routine's own heading — not the list card around all of them.
function routineCard(page: Page, title: string) {
  return page
    .getByRole('heading', { level: 3, name: title, exact: true })
    .locator('xpath=ancestor::div[contains(@class, "card")][1]');
}

async function openRoutineMenu(page: Page, title: string, item: 'Edit' | 'Delete') {
  const card = routineCard(page, title);
  await card.getByRole('button', { name: 'Routine options' }).click();
  await card.getByRole('button', { name: item }).click();
}

test.describe('Routines Management', () => {
  requireTestAccount();

  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('should create, edit, and delete a routine', async ({ page }) => {
    // A fresh title each run, so a routine left by an earlier failed run can't be picked up.
    const title = `E2E Routine ${Date.now()}`;
    const editedTitle = `${title} Edited`;

    // 1. Create
    await page.goto('/routines/create');
    await expect(page.getByRole('heading', { level: 1, name: 'Build routine' })).toBeVisible({ timeout: 10000 });

    const titleInput = page.getByPlaceholder('e.g. Push Day, Upper Body');
    await titleInput.fill(title);

    await page.getByRole('button', { name: 'Add exercise' }).click();
    const search = page.getByPlaceholder('Search exercises…');
    await expect(search).toBeVisible({ timeout: 5000 });
    await search.fill('Bench Press');
    const exerciseButton = page.locator('button').filter({ hasText: 'Bench Press (Barbell)' }).first();
    await expect(exerciseButton).toBeVisible({ timeout: 10000 });
    await exerciseButton.click();
    await page.getByRole('button', { name: /^Add 1 exercise/ }).click();
    await expect(page.locator('h4').filter({ hasText: /Bench Press/i }).first()).toBeVisible({ timeout: 5000 });

    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page).toHaveURL('/routines', { timeout: 10000 });
    await expect(routineCard(page, title)).toBeVisible({ timeout: 10000 });

    // 2. Edit
    await openRoutineMenu(page, title, 'Edit');
    await expect(page.getByRole('heading', { level: 1, name: 'Edit routine' })).toBeVisible({ timeout: 10000 });
    await page.getByPlaceholder('e.g. Push Day, Upper Body').fill(editedTitle);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page).toHaveURL('/routines', { timeout: 10000 });
    await expect(routineCard(page, editedTitle)).toBeVisible({ timeout: 10000 });

    // 3. Delete — the confirm dialog's button is also "Delete"
    await openRoutineMenu(page, editedTitle, 'Delete');
    await page.getByRole('button', { name: 'Delete', exact: true }).last().click();
    await expect(routineCard(page, editedTitle)).toHaveCount(0, { timeout: 10000 });
  });
});

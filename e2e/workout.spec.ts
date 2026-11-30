import { test } from '@playwright/test';
import { login, requireTestAccount } from './auth-helpers';
import { logSingleSetWorkout } from './workout-helpers';

test.describe('Active Workout Flow', () => {
  requireTestAccount();

  test.beforeEach(async ({ page }) => {
    await login(page);
  });

  test('should complete a full empty workout session', async ({ page }) => {
    await logSingleSetWorkout(page, '100', '8');
  });
});

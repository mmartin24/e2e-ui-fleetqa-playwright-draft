// Ported from the Cypress `login` command and `firstLogin` function in
// @rancher-ecp-qa/cypress-library (ISC license).
// Also ports `closeWelcomeModalIfPresent` from cypress/support/commands.ts.

import { test as setup, expect } from '@playwright/test';
import { requireEnv } from '../helpers/env';
import { closeWelcomeModalIfPresent } from '../helpers/ui';

setup('authenticate', async ({ page }) => {
  await page.goto('/auth/login');

  const firstTime = page.getByText('your first time visiting Rancher');
  const username = page.getByTestId('local-login-username');
  await firstTime.or(username).waitFor();

  if (await firstTime.isVisible()) {
    // ── first-login branch ────────────────────────────────────────────

    await page.getByRole('textbox', { name: 'Password' }).fill(requireEnv('RANCHER_PASSWORD'));
    await page.getByRole('button', { name: 'Log in with Local User' }).click();
    await page.getByText(/By checking/).click({ position: { x: 5, y: 5 } });
    await page.getByRole('button', { name: 'Continue' }).click();
  } else {
    // ── normal-login branch (existing) ────────────────────────────────

    await expect(username).toBeVisible();
    await username.fill(requireEnv('RANCHER_USER'));
    await page.getByRole('textbox', { name: 'Password' }).fill(requireEnv('RANCHER_PASSWORD'));

    const loginResponse = page.waitForResponse(
      (res) => res.request().method() === 'POST' && /\/v[13]-public\/.*login$/.test(res.url()),
    );

    await page.getByTestId('login-submit').click();
    await loginResponse;
  }

  // ── shared post-login steps ────────────────────────────────────────

  await expect(page.getByTestId('banner-title')).toContainText('Welcome to Rancher');

  await closeWelcomeModalIfPresent(page);

  await page.context().storageState({ path: 'playwright/.auth/rancher.json' });
});
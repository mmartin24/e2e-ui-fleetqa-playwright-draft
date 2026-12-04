// Ported from the Cypress `login` command and `firstLogin` function in
// @rancher-ecp-qa/cypress-library (ISC license).
// Also ports `closeWelcomeModalIfPresent` from cypress/support/commands.ts.
// Moved from tests/auth.setup.ts (setup project) to globalSetup (BP-28).

import fs from 'node:fs'; // directory is gitignored, absent on fresh clone
import { chromium, expect } from '@playwright/test';
import { closeWelcomeModalIfPresent, requireEnv } from './support/commands';

export default async function globalSetup(): Promise<void> {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      baseURL: requireEnv('RANCHER_URL'),
      ignoreHTTPSErrors: true,
      viewport: { width: 1596, height: 954 },
    });
    const page = await context.newPage();

    try {
      await page.goto('/auth/login');

      const firstTime = page.getByText('your first time visiting Rancher');
      const username = page.getByTestId('local-login-username');
      await firstTime.or(username).waitFor({ timeout: 30_000 });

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

      await expect(page.getByTestId('banner-title')).toContainText('Welcome to Rancher', { timeout: 30_000 });

      await closeWelcomeModalIfPresent(page);

      fs.mkdirSync('playwright/.auth', { recursive: true });
      await page.context().storageState({ path: 'playwright/.auth/rancher.json' });
    } finally {
      await context.close();
    }
  } finally {
    await browser.close();
  }
}
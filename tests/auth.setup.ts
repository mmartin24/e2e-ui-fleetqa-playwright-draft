// Ported from the Cypress `login` command in
// @rancher-ecp-qa/cypress-library (ISC license).

import { test as setup, expect } from '@playwright/test';
import { requireEnv } from '../helpers/env';

setup('authenticate', async ({ page }) => {
  await page.goto('/auth/login');

  await page.getByTestId('local-login-username').fill(requireEnv('RANCHER_USER'));
  await page.getByTestId('local-login-password').fill(requireEnv('RANCHER_PASSWORD'));

  const loginResponse = page.waitForResponse(
    (res) => res.request().method() === 'POST' && /\/v[13]-public\/.*login$/.test(res.url()),
  );

  await page.getByTestId('login-submit').click();
  await loginResponse;

  await expect(page.getByTestId('banner-title')).toContainText('Welcome to Rancher');

  await page.context().storageState({ path: 'playwright/.auth/rancher.json' });
});
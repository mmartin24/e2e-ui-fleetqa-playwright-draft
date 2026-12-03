// Ported from the Cypress `closeWelcomeModalIfPresent` command in
// repos/fleet-e2e/tests/cypress/support/commands.ts (ISC license).

import { Page, errors, expect } from '@playwright/test';
import { rancherAtLeast } from './env';

/**
 * Dismisses the Rancher release-welcome modal if it is present.
 * Skips entirely for Rancher < 2.16.
 */
export async function closeWelcomeModalIfPresent(page: Page): Promise<void> {
  if (!rancherAtLeast(16)) return;

  try {
    await page.getByTestId('release-welcome').waitFor({ state: 'visible', timeout: 10_000 });
  } catch (err: unknown) {
    if (err instanceof errors.TimeoutError) return;
    throw err;
  }

  await page.getByTestId('release-welcome-close').click();
  await expect(page.getByTestId('release-welcome')).toBeHidden();
}
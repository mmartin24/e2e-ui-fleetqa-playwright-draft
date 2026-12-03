// Ported from the Cypress `closeWelcomeModalIfPresent` command in
// repos/fleet-e2e/tests/cypress/support/commands.ts (ISC license).
// clickButton / byLabel / typeValue ported from
// @rancher-ecp-qa/cypress-library (ISC license).

import { Locator, Page, errors, expect } from '@playwright/test';
import { rancherAtLeast } from './env';

/** Escape regex special characters in a string. */
export function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Whitespace-tolerant substring match for Playwright getByText.
 * Cypress cy.contains is case-sensitive and whitespace-normalising;
 * Playwright getByText(string) is case-insensitive. A RegExp is matched
 * against raw element text, so we split on /\s+/ to tolerate any
 * whitespace the DOM may produce between text nodes.
 */
export function containsText(text: string): RegExp {
  const parts = text.trim().split(/\s+/);
  const escaped = parts.map(p => escapeRegExp(p));
  return new RegExp(escaped.join('\\s+'));
}

/**
 * Clicks the first visible button whose text contains the given label.
 * Ported from `clickButton(label)` — Cypress: `cy.get('.btn').contains(label).click()`.
 */
export async function clickButton(page: Page, label: string): Promise<void> {
  const escaped = escapeRegExp(label);
  await page.locator('.btn')
    .filter({ hasText: new RegExp(escaped) })
    .first()
    .click({ timeout: 10_000 });
  // .first(): cy.contains returns the first match
}

/**
 * Returns the input sibling of the text inside a `.labeled-input`
 * whose text starts with the given label.
 * Ported from `byLabel(label)` — Cypress: `.labeled-input` contains `^label` → `.siblings('input')`.
 */
export function byLabel(page: Page, label: string): Locator {
  const escaped = escapeRegExp(label);
  return page.locator('.labeled-input', { hasText: new RegExp('^' + escaped) })
    .locator('input')
    .first(); // cy.contains returns the first match
}

/**
 * Focuses, clears, and types a value into an input field identified by a label or selector.
 * Ported from `typeValue(label, value, noLabel)` — Cypress: `.focus().clear().type(value)`.
 * When `noLabel` is true, `label` is treated as a CSS selector instead.
 */
export async function typeValue(page: Page, label: string, value: string, noLabel = false): Promise<void> {
  const target = noLabel ? page.locator(label) : byLabel(page, label);
  await target.focus();
  await target.clear();
  await target.fill(value);
}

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
// Ported from fleet-e2e commands.ts and @rancher-ecp-qa/cypress-library (ISC).

import { Page, expect } from '@playwright/test';
import { rancherAtLeast, supportsAppBundles } from './env';
import { containsText } from './ui';

/** Click the burger/top-level menu button. Port of `burgerMenuToggle` from cypress-library. */
export async function burgerMenuToggle(page: Page): Promise<void> {
  await page.getByTestId('top-level-menu').click({ timeout: 12_000 });
}

/**
 * Click a menu entry by text. Port of `accesMenu(menu)` from cypress-library.
 * Cypress `cy.contains(menu).click()` — .first() used because cy.contains returns the first match.
 */
export async function accesMenu(page: Page, menu: string): Promise<void> {
  await page.getByText(containsText(menu)).first().click(); // .first(): cy.contains returns the first match
}

const globalNavMenus = [
  'Continuous Delivery',
  'Cluster Management',
  'Users & Authentication',
  'Global Settings',
];

/**
 * Navigate through the Rancher Access Menu. Port of `accesMenuSelection` from commands.ts.
 *
 * Handles Rancher 2.16+ cluster-switcher behavior, optional second menu,
 * and an optional final side-nav click for exact text match.
 */
export async function accesMenuSelection(
  page: Page,
  firstAccessMenu = 'Continuous Delivery',
  secondAccessMenu?: string,
  clickOption?: string,
): Promise<void> {
  // Open burger menu (burgerMenuToggle replaces cypressLib.burgerMenuToggle)
  await burgerMenuToggle(page);

  const isClusterName =
    firstAccessMenu !== 'local' && !globalNavMenus.includes(firstAccessMenu);

  if (rancherAtLeast(16) && isClusterName) {
    // Rancher 2.16+ uses a cluster switcher popover for non-static menus
    await page.locator('button[data-testid="cluster-switcher-trigger"]').click();
    await page
      .locator('#cluster-switcher-listbox')
      .getByText(containsText(firstAccessMenu))
      .first()
      .waitFor({ state: 'visible' }); // .first(): cy.contains returns the first match
    await page
      .locator('#cluster-switcher-listbox')
      .getByText(containsText(firstAccessMenu))
      .first()
      .click(); // .first(): cy.contains returns the first match
  } else {
    await page.getByText(containsText(firstAccessMenu)).first().waitFor({ state: 'visible' }); // .first(): cy.contains returns the first match
    await accesMenu(page, firstAccessMenu);
  }

  if (secondAccessMenu) {
    // 2.16's NavActionBar pushes side-nav entries below the fold
    await page
      .getByText(containsText(secondAccessMenu))
      .first()
      .scrollIntoViewIfNeeded(); // .first(): cy.contains returns the first match
    await page.getByText(containsText(secondAccessMenu)).first().waitFor({ state: 'visible' }); // .first(): cy.contains returns the first match
    await accesMenu(page, secondAccessMenu);
  }

  if (clickOption) {
    // Regex exact-match: ^clickOption$ (escapes special chars via quote)
    const escaped = clickOption.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    await page
      .locator('nav.side-nav')
      .getByText(new RegExp('^' + escaped + '$'))
      .first()
      .waitFor({ state: 'visible' }); // .first(): cy.contains returns the first match
    await page
      .locator('nav.side-nav')
      .getByText(new RegExp('^' + escaped + '$'))
      .first()
      .click(); // .first(): cy.contains returns the first match
  }

  // Ensure some title exists to prove the menu is loaded
  await expect(page.locator('div.title').last()).toBeAttached();
  await expect(page.locator('div.title').last()).toHaveText(/.+/);
}

/**
 * Navigate to either App Bundles or Git Repos depending on Rancher version.
 * Port of `continuousDeliveryMenuSelection` from commands.ts.
 */
export async function continuousDeliveryMenuSelection(page: Page): Promise<void> {
  if (supportsAppBundles()) {
    await accesMenuSelection(page, 'Continuous Delivery', 'App Bundles');
    // Cypress cy.contains returns the first match
    await expect(page.getByText(containsText('App Bundles')).first()).toBeVisible(); // .first(): cy.contains returns the first match
  } else {
    await accesMenuSelection(page, 'Continuous Delivery', 'Git Repos');
    // Cypress cy.contains returns the first match
    await expect(page.getByText(containsText('Git Repos')).first()).toBeVisible(); // .first(): cy.contains returns the first match
  }
}

/**
 * Toggle the Fleet namespace selector dropdown. Port of `fleetNamespaceToggle` from commands.ts.
 *
 * Original Cypress: `.click({ force: true })` on both clicks.
 * Using plain clicks here; force is not needed for these standard elements.
 */
export async function fleetNamespaceToggle(
  page: Page,
  toggleOption = 'local',
): Promise<void> {
  // Click the currently-selected namespace containing 'fleet-'
  await page.locator('.vs__selected-options').getByText(containsText('fleet-')).first().click(); // .first(): cy.contains returns the first match

  // Click the desired namespace option
  await page.getByText(containsText(toggleOption)).first().waitFor({ state: 'visible' }); // .first(): cy.contains returns the first match
  await page.getByText(containsText(toggleOption)).first().click(); // .first(): cy.contains returns the first match
}

/**
 * Toggle the namespace selector dropdown to a specific namespace.
 * Port of `nameSpaceMenuToggle` from commands.ts (~line 622).
 */
export async function nameSpaceMenuToggle(
  page: Page,
  namespaceName: string,
): Promise<void> {
  // Expect the namespace filter trigger to be visible
  await expect(page.locator('.top > .ns-filter')).toBeVisible();
  // Click the namespace filter button
  await page.locator('.top > .ns-filter').click();
  // Scroll the namespace item into view and click it
  // Cypress `cy.get('div.ns-item').contains(namespaceName).scrollIntoView()` —
  // .first() because cy.contains returns the first match
  await page
    .locator('div.ns-item')
    .getByText(containsText(namespaceName))
    .first()
    .scrollIntoViewIfNeeded();
  await page
    .locator('div.ns-item')
    .getByText(containsText(namespaceName))
    .first()
    .click(); // .first(): cy.contains returns the first match
  // Close the namespace dropdown
  // Cypress used `click({ force: true })`; plain click first — force only if
  // the live run proves it needed, with a comment.
  await page
    .locator('div.ns-dropdown.ns-open > i.icon.icon-chevron-up')
    .click();
}
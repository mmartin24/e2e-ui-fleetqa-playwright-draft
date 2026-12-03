// Ported from fleet-e2e commands.ts.

import { Page, expect } from '@playwright/test';
import { escapeRegExp } from './ui';

export const noRowsMessages = [
  'There are no rows to show.',
  'There are no rows which match your search query.',
  // 2.16 shows this intro box instead of an empty table when the last HelmOp is gone.
  'No Helm Ops have been added',
];

export const noAppBundleOrGitRepoPresentMessages = [
  'No Git Repos have been added',
  'No repositories have been added',
  'No App Bundles have been created',
];

/**
 * Filter text in the table search box.
 *
 * 2.16 moved "search-box" onto a LabeledInput wrapper div; the real
 * input is inside it. With 2.16's table-views layout (feature
 * ui-configurable-tables) it is a contenteditable query box instead.
 */
export async function filterInSearchBox(page: Page, filterText: string): Promise<void> {
  // Combined locator: one of the three possible inputs
  const box = page.locator('input.search-box, .search-box input, [data-testid="table-views-query"]');
  await box.waitFor({ state: 'visible' });
  await box.clear();
  await box.fill(filterText);
  // blur() closes the query box's suggestion list, which otherwise covers the first rows.
  await box.evaluate((el) => { if (typeof (el as HTMLElement).blur === 'function') (el as HTMLElement).blur(); });
}

/**
 * Verify that row `rowNumber` contains the expected text fragments/patterns.
 *
 * Waits until row 0 exists non-empty, then asserts on the target row's
 * trimmed, whitespace-normalized text. String values use include,
 * RegExp values use match.
 */
export async function verifyTableRow(
  page: Page,
  rowNumber: number,
  expected1?: string | RegExp,
  expected2?: string | RegExp,
  timeout = 60_000,
): Promise<void> {
  // Ensure table is loaded and visible (port of cy.contains('tr.main-row...') wait)
  // .first(): cy.contains returns the first match
  const firstRow = page.locator('tr.main-row[data-testid="sortable-table-0-row"]').first();
  await expect(firstRow).toBeAttached({ timeout: 25_000 });
  await expect(firstRow).not.toBeEmpty({ timeout: 25_000 });

  const row = page.locator(
    `table > tbody > tr.main-row[data-testid="sortable-table-${rowNumber}-row"]`,
  );

  await expect(async () => {
    // allTextContents().join('') parity with jQuery .text() concatenating multiple elements
    const text = ((await row.allTextContents()).join('') ?? '').replace(/\s+/g, ' ').trim();

    if (expected1 instanceof RegExp) {
      expect(text).toMatch(expected1);
    } else if (expected1) {
      expect(text).toContain(expected1);
    }

    if (expected2 instanceof RegExp) {
      expect(text).toMatch(expected2);
    } else if (expected2) {
      expect(text).toContain(expected2);
    }
  }).toPass({ timeout });
}

/**
 * Delete the currently selected rows via the table-actions bar.
 *
 * 2.16's table-views layout moved the Delete button into the
 * "N Selected" menu; older layouts keep it as a standalone button.
 */
export async function deleteSelectedRows(page: Page): Promise<void> {
  const hasTableViewsQuery = page.locator('[data-testid="table-views-query"]');

  if ((await hasTableViewsQuery.count()) > 0) {
    // 2.16 table-views layout: selection actions bar
    await page.locator('[data-testid$="-selection-actions"]').click();
    await page
      .locator('[data-testid$="-selection-action-delete"]')
      .click({ modifiers: ['Control'] });
  } else {
    // Older layout: standalone Delete button
    await page.locator('.btn', { hasText: 'Delete' }).first().click({ modifiers: ['Control'] });
    // .first() because cy.contains returns the first match
  }
}

/**
 * Delete all rows until the table shows an empty state.
 *
 * Port of the Cypress `deleteAll` command. The Cypress branch
 * `if ($body.text().match('/Actions/'))` checks for the literal string
 * "/Actions/" in body text — this is a debugging artifact and never
 * matches production content; it is intentionally NOT ported.
 *
 * @param fleetCheck - when true, verify fleet empty-messages; otherwise verify generic no-rows messages.
 * @param textCheckTimeout - max time to wait for the table to load before deciding what to delete.
 * @param confirmEmpty - when false, fire the delete actions but skip the empty-state assertion.
 */
export async function deleteAll(
  page: Page,
  fleetCheck = true,
  textCheckTimeout = 30_000,
  confirmEmpty = true,
): Promise<void> {
  const allMessages = [
    ...noAppBundleOrGitRepoPresentMessages,
    ...noRowsMessages,
  ];

  // Wait for table to load (rows, checkboxes, or an empty-state message)
  await expect(async () => {
    const bodyText = await page.locator('body').textContent();
    const hasCheckboxes = await page.locator('td.row-check .selection-checkbox').count();
    const hasEmptyMsg = allMessages.some((m) => bodyText?.includes(m));
    expect(hasCheckboxes > 0 || hasEmptyMsg, 'table loaded').toBe(true);
  }).toPass({ timeout: textCheckTimeout });

  // Single pass: if Delete text or checkboxes present, select and delete
  const bodyText = await page.locator('body').textContent();
  const hasDeleteBtn = bodyText?.includes('Delete');
  const hasCheckboxes = await page.locator('td.row-check .selection-checkbox').count();

  if (hasDeleteBtn || hasCheckboxes > 0) {
    // Select the row by clicking the row checkbox column
    const checkboxCell = page.locator('[width="30"] > .checkbox-outer-container.check');
    await checkboxCell.click({ timeout: 50_000 });

    // Verify checkbox state changed (Cypress used `.first()`)
    await expect(
      page.locator('span.checkbox-custom[aria-checked="true"]').first(),
    ).toBeVisible({ timeout: 50_000 }); // .first(): cy.contains returns the first match

    // Trigger the delete action
    await deleteSelectedRows(page);
  }

  if (!confirmEmpty) return;

  // Verify the table reached an empty state with the appropriate message
  const fleetMessages = [...noAppBundleOrGitRepoPresentMessages];
  const genericMessages = [...noRowsMessages];

  if (fleetCheck) {
    const regex = new RegExp(fleetMessages.map(escapeRegExp).join('|'));
    // .first(): cy.contains returns the first match
    await expect(page.getByText(regex).first()).toBeVisible({ timeout: textCheckTimeout });
  } else {
    const regex = new RegExp(genericMessages.map(escapeRegExp).join('|'));
    // .first(): cy.contains returns the first match
    await expect(page.getByText(regex).first()).toBeVisible({ timeout: textCheckTimeout });
  }
}
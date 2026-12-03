// Ported from fleet-e2e commands.ts.

import { Page, errors, expect } from '@playwright/test';
import { escapeRegExp, containsText } from './ui';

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

  // Determine element type: input/select vs contenteditable/div
  const tagName = await box.evaluate((el) => el.tagName?.toUpperCase() ?? '');

  // Wrap the entire clear+type+verify cycle in toPass so that keystrokes
  // getting dropped (common on Rancher 2.16 contenteditable query box)
  // are retried until they land.
  await expect(async () => {
    await box.click();
    // Select all and delete to clear
    await box.press('ControlOrMeta+a');
    await box.press('Delete');
    // Verify the box is empty before typing the new text
    if (tagName === 'INPUT') {
      await expect(box).toHaveValue('');
    } else {
      await expect(box).toHaveText('');
    }
    // Type the filter text character-by-character
    await box.pressSequentially(filterText, { delay: 30 });

    // Verify the typed text is actually present in the box.
    if (tagName === 'INPUT') {
      await expect(box).toHaveValue(filterText);
    } else {
      await expect(box).toContainText(filterText);
    }
  }).toPass({ timeout: 15_000 });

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

/**
 * Open the three-dot menu on a table row and select an option.
 *
 * Port of the Cypress `open3dotsMenu` command (commands.ts ~line 506).
 * Three modes:
 *   - checkNotInMenu: verify a selection is NOT in the menu, then close.
 *   - selection:      open menu, click the matching option, handle pop-ups.
 *   - neither:        open menu only (rare).
 *
 * Sleeps from the Cypress source (cy.wait 500 ms) were replaced by
 * visibility/attached waits per Playwright best practices.
 *
 * @param page        - Playwright page
 * @param name        - Row name to locate within `tr.main-row`
 * @param selection   - Menu option text to click (optional)
 * @param checkNotInMenu - When true, assert `selection` is NOT present in menu
 */
export async function open3dotsMenu(
  page: Page,
  name: string,
  selection?: string,
  checkNotInMenu = false,
): Promise<void> {
  // Locate the table row containing `name`.
  // .first(): cy.contains('tr.main-row', name) returns the first match.
  const row = page.locator('tr.main-row').filter({ hasText: containsText(name) }).first();
  await expect(row).toBeAttached();

  // Open the three-dot action button inside the row.
  const actionBtn = row.locator('.icon.icon-actions');
  await actionBtn.click();

  if (checkNotInMenu === true && selection) {
    // Verify the selection is NOT present in the menu.
    // The original Cypress code iterated every element and checked
    // non-matching ones; it only truly validated when elements existed.
    // We verify the selection itself is absent (the meaningful assertion).
    // .first(): either menu container variant
    await expect(page.locator('.list-unstyled.menu, div.dropdownTarget').first()).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText(containsText(selection))).not.toBeVisible({ timeout: 10_000 });

    // Close the menu.
    await page.click('body', { position: { x: 0, y: 0 } });
    return;
  }

  if (selection) {
    // Select the menu option.
    // Use getByText (smallest element with text) instead of hasText filter to match
    // Cypress containsText behavior — avoids the dropdownTarget container matching.
    // .first(): cy.contains returns the first match
    const option = page.locator('.list-unstyled.menu, div.dropdownTarget')
      .getByText(containsText(selection)).first();
    await expect(option).toBeVisible({ timeout: 15_000 });

    await option.click();

    if (selection === 'Force Update') {
      // Handle the Force Update confirmation popup.
      let popupShown = true;
      try {
        await page.locator('.card-title > h4').filter({ hasText: 'Force Update' }).waitFor({ state: 'visible', timeout: 5_000 });
      } catch (err: unknown) {
        if (err instanceof errors.TimeoutError) popupShown = false;
        else throw err;
      }

      if (popupShown) {
        // Click the confirmation button.
        const confirmBtn = page.locator('[data-testid="deactivate-driver-confirm"] > span');
        await expect(confirmBtn).toBeVisible({ timeout: 10_000 });
        await expect(confirmBtn).toContainText('Update');
        await confirmBtn.click();

        // Retry: if the object is modified the button reappears with "Update".
        // .first(): cy.contains/get returns the first match
        const btn = page.locator('[data-testid="deactivate-driver-confirm"] > span');
        // Cypress cy.wait(500): give a successful update time to close the dialog.
        try { await btn.first().waitFor({ state: 'detached', timeout: 2_000 }); } catch (err: unknown) { if (!(err instanceof errors.TimeoutError)) throw err; }
        if ((await btn.count()) > 0) {
          // .first(): cy.contains/get returns the first match
          const text = (await btn.first().textContent())?.trim();
          if (text === 'Update') {
            // Button text is already "Update" — do not click again.
          } else {
            await expect(btn.first()).toHaveText(/^\s*Update\s*$/, { timeout: 30_000 });
            await confirmBtn.click();
          }
        }
      }
    }

    // Ensure the dropdown is dismissed (Cypress:
    // cy.contains('Edit Config').should('not.exist')).
    await expect(page.getByText(containsText('Edit Config'))).toHaveCount(0, { timeout: 10_000 });
  }
}
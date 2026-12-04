// Ported from Cypress p0_fleet.spec.ts, fleet-e2e commands.ts, and
// @rancher-ecp-qa/cypress-library (ISC license).
// Merged from helpers/env.ts, helpers/ui.ts, helpers/nav.ts, helpers/table.ts,
// helpers/fleet.ts, and helpers/yaml.ts (BP-31).

import fs from 'node:fs';
import nodePath from 'node:path';

import type { Locator, Page } from '@playwright/test';
import { errors, expect } from '@playwright/test';

// ===== env =====

/** Throws when the given environment variable is unset or empty. */
export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing env var: ${name}`);
  }
  return value;
}

/** Returns the RANCHER_VERSION env var, or empty string when unset. */
export function rancherVersion(): string {
  return process.env.RANCHER_VERSION ?? '';
}

/**
 * Returns true when the Rancher minor version is >= `minor`.
 *
 * Parses a `/2.<minor>` token from the version string. Examples that
 * match: `head/2.16`, `prime/2.15.3`. Non-matching: `v2.16-head`,
 * `2.16`.
 * An empty or unparsable version returns false.
 *
 * Ported from the Cypress helper `isRancherVersionAtLeast`.
 */
export function rancherAtLeast(minor: number): boolean {
  const version = rancherVersion();
  if (!version) return false;

  const match = version.match(/\/2\.(\d+)/);
  if (!match) return false;

  return parseInt(match[1], 10) >= minor;
}

/**
 * Returns true when the Rancher version is 2.12 or above.
 *
 * Matches the same patterns as the Cypress helper
 * `supported_versions_212_and_above`: `prime/2.15.3`, `head/2.16`, etc.
 * An empty version returns false.
 *
 * Ported from the Cypress helper `supported_versions_212_and_above`.
 */
export function supportsAppBundles(): boolean {
  const version = rancherVersion();
  if (!version) return false;

  const regexes = [
    /^(prime|prime-optimus|prime-optimus-alpha|prime-alpha|prime-rc|alpha)\/2\.(1[2-9]|[2-9]\d+)(\..*)?$/,
    /^head\/2\.(1[2-9])$/,
  ];

  return regexes.some((r) => r.test(version));
}

// ===== ui =====

/**
 * Wait until the DOM is quiet for a given period.
 *
 * Rancher re-renders forms on user input (mutations at ~36 ms and ~89 ms
 * after an "Add Path" click), which resets new inputs to the model value.
 * Anything typed before the second render is wiped. After the DOM has been
 * quiet for the configured period, typing is stable.
 */
export async function waitForDomQuiet(
  page: Page,
  quietMs = 200,
  maxMs = 5_000,
): Promise<void> {
  await page.evaluate(
    ({ quietMs, maxMs }) =>
      new Promise<void>((resolve) => {
        if (document.body === null) { resolve(); return; }

        let quietTimer: ReturnType<typeof setTimeout> | null = null;
        let maxTimer: ReturnType<typeof setTimeout> | null = null;
        let done = false;

        const stop = () => {
          if (quietTimer) clearTimeout(quietTimer);
          if (maxTimer) clearTimeout(maxTimer);
          observer.disconnect();
          done = true;
          resolve();
        };

        const observer = new MutationObserver(() => {
          if (done) return;
          if (quietTimer) clearTimeout(quietTimer);
          quietTimer = setTimeout(stop, quietMs);
        });

        observer.observe(document.body, {
          subtree: true,
          childList: true,
          attributes: true,
          characterData: true,
        });
        quietTimer = setTimeout(stop, quietMs);

        maxTimer = setTimeout(() => {
          stop();
        }, maxMs);
      }),
    { quietMs, maxMs },
  );
}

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

// ===== nav =====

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
  // Wait for the dropdown animation to finish so subsequent typing
  // doesn't land in the dropdown instead of the target input.
  await expect(page.locator('div.ns-dropdown.ns-open')).toHaveCount(0);
  await waitForDomQuiet(page);
}

// ===== table =====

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

  await waitForDomQuiet(page);

  // Single pass: clear, type, verify — no retry loop.
  await box.click();
  // Select all and delete to clear
  await box.press('ControlOrMeta+a');
  await box.press('Delete');
  // Verify the box is empty before typing the new text
  const tagName = await box.evaluate((el) => el.tagName?.toUpperCase() ?? '');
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

// ===== yaml =====

// Minimal CodeMirror 5 host: the element carries a CodeMirror instance.
interface CmHost extends Element {
  CodeMirror?: {
    getValue(): string;
    setValue(v: string): void;
  };
}

// Minimal CodeMirror 6 view type — only the members we actually call.
interface Cm6View {
  state: { doc: { toString(): string; length: number } };
  dispatch(spec: unknown): void;
  constructor: {
    scrollIntoView(
      pos: number,
      options?: { y?: string | number }
    ): { type: symbol };
  };
}

// Non-standard CodeMirror attributes living on .cm-content elements.
interface CmContent extends HTMLElement {
  cmTile?: { root?: { view?: Cm6View } };
  cmView?: { rootView?: { view?: Cm6View } };
}

const editorSelector = '.CodeMirror, .cm-editor';

/**
 * Read the full YAML from the editor.
 */
export async function getYamlEditorValue(page: Page): Promise<string> {
  // .first(): port of Cypress codeMirrorElement[0], first editor in DOM order
  await page.locator(editorSelector).first().waitFor();
  return page.evaluate((sel: string) => {
    const el = document.querySelector(sel);
    if (!el) throw new Error('YAML editor: element not found');
    const host = el as unknown as CmHost;
    if (host.CodeMirror) return host.CodeMirror.getValue();
    const content = (el.querySelector('.cm-content') ??
      null) as unknown as CmContent;
    const view = (content?.cmTile?.root as { view?: Cm6View })?.view
      ?? (content?.cmView as { rootView?: { view?: Cm6View } })
        ?.rootView?.view;
    if (!view) throw new Error(
      'YAML editor: no CodeMirror 5 instance or CodeMirror 6 view found',
    );
    return view.state.doc.toString();
  }, editorSelector);
}

/**
 * Replace the full YAML content in the editor.
 */
export async function setYamlEditorValue(
  page: Page,
  value: string,
): Promise<void> {
  // .first(): port of Cypress codeMirrorElement[0], first editor in DOM order
  await page.locator(editorSelector).first().waitFor();
  return page.evaluate((arg: Array<string | undefined>) => {
    const el = document.querySelector(arg[0]!);
    if (!el) throw new Error('YAML editor: element not found');
    const host = el as unknown as CmHost;
    if (host.CodeMirror) { host.CodeMirror.setValue(arg[1]!); return; }
    const content = (el.querySelector('.cm-content') ??
      null) as unknown as CmContent;
    const view = (content?.cmTile?.root as { view?: Cm6View })?.view
      ?? (content?.cmView as { rootView?: { view?: Cm6View } })
        ?.rootView?.view;
    if (!view) throw new Error(
      'YAML editor: no CodeMirror 5 instance or CodeMirror 6 view found',
    );
    view.dispatch({
      changes: { from: 0, to: view.state.doc.length, insert: arg[1]! },
    });
  }, [editorSelector, value]);
}

/**
 * Scroll the editor viewport so that *text* is visible.
 * CodeMirror 5 does not need this (no virtual scrolling).
 */
export async function scrollYamlEditorTo(
  page: Page,
  text: string,
): Promise<void> {
  // .first(): port of Cypress codeMirrorElement[0], first editor in DOM order
  await page.locator(editorSelector).first().waitFor();
  return page.evaluate((arg: Array<string | undefined>) => {
    const el = document.querySelector(arg[0]!);
    if (!el) throw new Error('YAML editor: element not found');
    const host = el as unknown as CmHost;
    if (host.CodeMirror) return;
    const content = (el.querySelector('.cm-content') ??
      null) as unknown as CmContent;
    const view = (content?.cmTile?.root as { view?: Cm6View })?.view
      ?? (content?.cmView as { rootView?: { view?: Cm6View } })
        ?.rootView?.view;
    if (!view) throw new Error(
      'YAML editor: no CodeMirror 5 instance or CodeMirror 6 view found',
    );
    const pos = view.state.doc.toString().indexOf(arg[1]!);
    view.dispatch({
      effects: view.constructor.scrollIntoView(Math.max(pos, 0), {
        y: 'center',
      }),
    });
  }, [editorSelector, text]);
}

// ===== fleet =====

/**
 * Configure Git or Helm repository authentication on the Git Repo Create form.
 * Port of `gitRepoAuth` from commands.ts.
 */
export async function gitRepoAuth(
  page: Page,
  gitOrHelmAuth = 'Git',
  gitAuthType?: string,
  userOrPublicKey?: string,
  pwdOrPrivateKey?: string,
  helmRepoURLRegex?: string,
): Promise<void> {
  // Advanced step re-renders after Next; a click during it does not open the dropdown
  await waitForDomQuiet(page);

  // Click the Git/Helm Authentication header
  // .first(): cy.contains returns the first match
  await page.getByText(containsText(`${gitOrHelmAuth} Authentication`)).first().click();

  // Select the auth type from dropdown
  // Cypress matchCase: false; .first(): cy.contains returns the first match
  const authSelect = page.locator('ul.vs__dropdown-menu > li > div').filter({ hasText: new RegExp(escapeRegExp(gitAuthType ?? ''), 'i') }).first();
  await expect(authSelect).toBeVisible({ timeout: 15_000 });
  await authSelect.click();

  // Helm URL regex field — before the type branches so it fires first
  if (helmRepoURLRegex) {
    await typeValue(page, 'Helm Repos', helmRepoURLRegex, false);
  }

  if (gitAuthType === 'http') {
    if (userOrPublicKey) {
      await typeValue(page, 'Username', userOrPublicKey);
    }
    await typeValue(page, 'Password', pwdOrPrivateKey ?? '');
  } else if (gitAuthType === 'ssh') {
    // typeValue does not work for the SSH textareas, so fill them directly
    // .nth(...): the two textareas have no distinguishing attribute
    if (userOrPublicKey) {
      const ta0 = page.locator('textarea.no-resize.no-ease').nth(0);
      await expect(async () => { await ta0.fill(userOrPublicKey); await expect(ta0).toHaveValue(userOrPublicKey); }).toPass({ timeout: 15_000 });
      await ta0.blur();
    }
    if (pwdOrPrivateKey) {
      const ta1 = page.locator('textarea.no-resize.no-ease').nth(1);
      await expect(async () => { await ta1.fill(pwdOrPrivateKey); await expect(ta1).toHaveValue(pwdOrPrivateKey); }).toPass({ timeout: 15_000 });
      await ta1.blur();
    }
  } else if (gitAuthType && gitAuthType !== 'http' && gitAuthType !== 'ssh') {
    // Fallback: click the literal auth type text as an option
    // .first(): cy.contains returns the first match
    await page.getByText(containsText(gitAuthType)).first().click();
  }
}

/**
 * Check a Git Repo's deployment status on its detail page.
 * Port of `clickCreateGitRepo(local)` from commands.ts.
 * Replaces the Cypress `cy.wait(1000)` with a visibility assertion.
 */
export async function clickCreateGitRepo(page: Page, local = false): Promise<void> {
  if (supportsAppBundles()) {
    if (local) {
      await fleetNamespaceToggle(page, 'fleet-local');
    }
    await clickButton(page, 'Create App Bundle');
    await expect(page.getByText(containsText('App Bundle: Create'))).toBeVisible();
    // .first(): Cypress cy.contains returns the first match
    await page.locator('main').getByText(containsText('Git Repos')).first().click();
    await expect(page.getByText(containsText('App Bundle: Create'))).toBeVisible();
  } else {
    if (local) {
      await fleetNamespaceToggle(page, 'fleet-local');
    }
    await clickButton(page, 'Add Repository');
    await expect(page.getByText(containsText('Git Repo:'))).toBeVisible();
  }
}

/**
 * Add a path on the Git Repo Create form.
 * Port of `addPathOnGitRepoCreate(path, index)` from commands.ts.
 */
export async function addPathOnGitRepoCreate(
  page: Page,
  path: string,
  index = 0,
): Promise<void> {
  await clickButton(page, 'Add Path');
  const input = page.locator(
    `[data-testid="array-list-box${index}"] input[placeholder="e.g. /directory/in/your/repo"]`,
  );
  await expect(input).toBeVisible();
  await waitForDomQuiet(page);
  await input.pressSequentially(path, { delay: 50 });
  await expect(input).toHaveValue(path);
}

/**
 * Options for `addFleetGitRepo`.
 */
export interface AddFleetGitRepoOpts {
  repoName: string;
  repoUrl: string;
  branch?: string;
  path?: string;
  path2?: string;
  fleetNamespace?: string;
  local?: boolean;
  gitOrHelmAuth?: string;
  gitAuthType?: string;
  userOrPublicKey?: string;
  pwdOrPrivateKey?: string;
  helmRepoURLRegex?: string;
  tlsOption?: string;
  tlsCertificate?: string;
}

/**
 * Create a Fleet Git Repo via the UI wizard.
 * Port of `addFleetGitRepo({...})` from commands.ts — non-edit path only.
 */
export async function addFleetGitRepo(
  page: Page,
  opts: AddFleetGitRepoOpts,
): Promise<void> {
  const {
    repoName,
    repoUrl,
    branch,
    path,
    path2,
    local = false,
    tlsOption,
    tlsCertificate,
    gitOrHelmAuth,
    gitAuthType,
    userOrPublicKey,
    pwdOrPrivateKey,
    helmRepoURLRegex,
  } = opts;

  await continuousDeliveryMenuSelection(page);
  await clickCreateGitRepo(page, local);
  await typeValue(page, 'Name', repoName);
  await clickButton(page, 'Next');
  await typeValue(page, 'Repository URL', repoUrl);
  if (branch) {
    await typeValue(page, 'Branch Name', branch);
  }
  // TODO(bp): editConfig, revision, deployToTarget, targetClusterName, allowedTargetNamespace, keepResources, correctDrift not ported yet
  if (path) {
    await addPathOnGitRepoCreate(page, path);
  }
  if (path2) {
    await addPathOnGitRepoCreate(page, path2, 1);
  }
  await clickButton(page, 'Next');
  // Repository details -> Target details -> Advanced (auth and TLS live on the last step)
  await clickButton(page, 'Next');
  // Git Authentication: port of cy.gitRepoAuth from commands.ts
  if (gitAuthType) {
    await gitRepoAuth(page, gitOrHelmAuth, gitAuthType, userOrPublicKey, pwdOrPrivateKey, helmRepoURLRegex);
  }
  // TLS Certificate Verification: cy.contains returns the first match
  if (tlsOption) {
    await page.getByText(containsText('TLS Certificate Verification')).first().click();
    // Cypress matchCase: false; .first(): cy.contains returns the first match
    const tlsSelect = page.locator('ul.vs__dropdown-menu > li > div').filter({ hasText: new RegExp(escapeRegExp(tlsOption), 'i') }).first();
    await expect(tlsSelect).toBeVisible({ timeout: 15_000 });
    await tlsSelect.click();

    // Cypress uses assignment in condition (tlsOption = '...') which always evaluates true;
    // real option text is 'Specify additional certificates to be accepted', so check cert instead.
    if (tlsCertificate) {
      // TLS certificate path must anchor to repo root, not process.cwd().
      const certContent = fs.readFileSync(nodePath.resolve(__dirname, '..', tlsCertificate), 'utf8');
      const textarea = page.locator('textarea[placeholder="Paste in one or more certificates, starting with -----BEGIN CERTIFICATE----"]');
      await expect(async () => {
        await textarea.fill(certContent);
        await expect(textarea).toHaveValue(certContent);
      }).toPass({ timeout: 15_000 });
    }
  }
}

/**
 * Check a Git Repo's deployment status on its detail page.
 * Port of `checkGitRepoStatus(repoName, bundles, resources, opts)` from commands.ts.
 */
export async function checkGitRepoStatus(
  page: Page,
  repoName: string,
  bundles?: string,
  resources?: string,
  opts?: { timeout?: number; repoStatus?: string },
): Promise<void> {
  const { timeout = 30_000, repoStatus = 'Active' } = opts ?? {};

  await verifyTableRow(page, 0, repoStatus, repoName);
  // Click the row link: on 2.16+ a bare getByText() can match the filter text in the search box
  await page.locator('td.col-link-detail a').filter({ hasText: containsText(repoName) }).first().click();
  // .first(): cy.contains returns the first match
  await expect(
    page.locator('.primaryheader > h1, h1 > span.resource-name.masthead-resource-title').filter({ hasText: containsText(repoName) }),
  ).toBeVisible();

  if (bundles) {
    await expect(page.getByText(containsText('Bundles ready'))).toBeVisible({ timeout });
    // The two status boxes have no distinguishing attribute in the Cypress source
    await expect(page.locator('div.fleet-status').nth(0)).toHaveText(
      new RegExp(`\\s*${escapeRegExp(bundles)}\\s+Bundles\\s+ready\\s*`),
      { timeout },
    );
  }

  if (resources) {
    await expect(page.getByText(containsText('Resources ready'))).toBeVisible({ timeout });
    // The two status boxes have no distinguishing attribute in the Cypress source
    // .nth(1): resources box, mirrors cy.get('div.fleet-status').eq(1); no attribute distinguishes the two status boxes
    await expect(page.locator('div.fleet-status').nth(1)).toHaveText(
      new RegExp(`\\s*${escapeRegExp(resources)}\\s+Resources\\s+ready\\s*`),
      { timeout },
    );
  } else {
    // On downstream clusters (v2.9+), resources are affected by cluster count.
    // Avoid specifying 'resources' for tests in 'fleet-default' to allow automatic verification.
    // Checks for the "X / X Resources ready" pattern with matching halves.
    await expect(async () => {
      // .nth(1): resources box, mirrors cy.get('div.fleet-status').eq(1); no attribute distinguishes the two status boxes
    const text = await page.locator('div.fleet-status').nth(1).textContent();
      const normalized = text?.replace(/\s+/g, ' ').trim() ?? '';
      expect(normalized).toMatch(/.*([1-9]\d*) \/ \1 Resources ready/);
    }).toPass({ timeout });
  }
}

/**
 * Delete all Git Repos from fleet-local, fleet-default, and an optional custom namespace.
 * Port of `deleteAllFleetRepos(namespaceName)` from commands.ts.
 */
export async function deleteAllFleetRepos(page: Page, namespaceName?: string): Promise<void> {
  await continuousDeliveryMenuSelection(page);
  await fleetNamespaceToggle(page, 'fleet-local');
  await deleteAll(page);
  await fleetNamespaceToggle(page, 'fleet-default');
  await deleteAll(page);
  if (namespaceName) {
    await fleetNamespaceToggle(page, namespaceName);
    await deleteAll(page);
  }
}

/**
 * Verify a Git Job has been deleted after a GitRepo is cleaned up.
 * Port of `verifyJobDeleted(repoName, verifyJobDeletedEvent)` from commands.ts.
 */
export async function verifyJobDeleted(
  page: Page,
  repoName: string,
  verifyJobDeletedEvent = true,
): Promise<void> {
  if (verifyJobDeletedEvent) {
    // Click "Recent Events" tab inside the tab list
    await page.locator('ul[role="tablist"]').getByText(containsText('Recent Events')).click();
    // Check for the job deletion event message.
    // .first(): porting Cypress cy.contains which returns the first match
    await expect(
      page.locator(
        'section#events table, section[data-testid="tab-panel-events"] table',
      )
        .getByText(containsText('job deletion triggered because job succeeded'))
        .first(),
    ).toBeVisible({ timeout: 20_000 });
  }

  // Confirm job disappears from the Jobs workload list
  await accesMenuSelection(page, 'local', 'Workloads', 'Jobs');
  await nameSpaceMenuToggle(page, 'All Namespaces');
  await filterInSearchBox(page, repoName);
  await expect(
    page.locator('table > tbody > tr').getByText(containsText('There are no rows which match your search query.')),
  ).toBeVisible();
}

/**
 * Check deployed application status (present or not).
 * Port of `checkApplicationStatus` from commands.ts.
 */
export async function checkApplicationStatus(
  page: Page,
  appName: string,
  clusterName = 'local',
  appNamespace = 'Only User Namespaces',
  present = true,
  firstNav = 'Workloads',
  resourceToCheck = 'Pods',
): Promise<void> {
  await accesMenuSelection(page, clusterName, firstNav, resourceToCheck);
  await nameSpaceMenuToggle(page, appNamespace);
  await filterInSearchBox(page, appName);

  if (present) {
    await expect(page.locator('table > tbody > tr.main-row[data-testid="sortable-table-0-row"]')).toContainText(appName, { timeout: 60_000 });
  } else {
    // cy.get('td > span, td.text-center > span').invoke('text').should('be.oneOf', noRowsMessages)
    // .first(): either selector variant may match more elements; Cypress checks the text of the first match only
    const span = page.locator('td > span, td.text-center > span').first();
    await expect(async () => {
      const text = await span.textContent();
      expect(noRowsMessages).toContain(text ?? '');
    }).toPass();
  }
}
// Ported from fleet-e2e commands.ts.

import { Page, expect } from '@playwright/test';
import { supportsAppBundles } from './env';
import {
  continuousDeliveryMenuSelection,
  fleetNamespaceToggle,
  accesMenuSelection,
} from './nav';
import { clickButton, typeValue, escapeRegExp } from './ui';
import { verifyTableRow, deleteAll } from './table';

/**
 * Click the "Create Git Repo" / "Add Repository" button.
 * Port of `clickCreateGitRepo(local)` from commands.ts.
 * Replaces the Cypress `cy.wait(1000)` with a visibility assertion.
 */
export async function clickCreateGitRepo(page: Page, local = false): Promise<void> {
  if (supportsAppBundles()) {
    if (local) {
      await fleetNamespaceToggle(page, 'fleet-local');
    }
    await clickButton(page, 'Create App Bundle');
    await expect(page.getByText('App Bundle: Create')).toBeVisible();
    // .first(): Cypress cy.contains returns the first match
    await page.locator('main').getByText('Git Repos').first().click();
    await expect(page.getByText('App Bundle: Create')).toBeVisible();
  } else {
    if (local) {
      await fleetNamespaceToggle(page, 'fleet-local');
    }
    await clickButton(page, 'Add Repository');
    await expect(page.getByText('Git Repo:')).toBeVisible();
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
  // The row re-renders after 'Add Path' and drops keystrokes; retry until the input holds the full value.
  await expect(async () => {
    await input.fill('');
    await input.pressSequentially(path, { delay: 50 });
    await expect(input).toHaveValue(path);
  }).toPass({ timeout: 15_000 });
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
  } = opts;

  await continuousDeliveryMenuSelection(page);
  await clickCreateGitRepo(page, local);
  await typeValue(page, 'Name', repoName);
  await clickButton(page, 'Next');
  await typeValue(page, 'Repository URL', repoUrl);
  if (branch) {
    await typeValue(page, 'Branch Name', branch);
  }
  // TODO(bp): editConfig, revision, auth, tls, deployToTarget, targetClusterName, allowedTargetNamespace, keepResources, correctDrift not ported yet
  if (path) {
    await addPathOnGitRepoCreate(page, path);
  }
  if (path2) {
    await addPathOnGitRepoCreate(page, path2, 1);
  }
  await clickButton(page, 'Next');
  await clickButton(page, 'Next');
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
  await page.locator('td.col-link-detail a').filter({ hasText: repoName }).first().click();
  // .first(): cy.contains returns the first match
  await expect(
    page.locator('.primaryheader > h1, h1 > span.resource-name.masthead-resource-title').filter({ hasText: repoName }),
  ).toBeVisible();

  if (bundles) {
    await expect(page.getByText('Bundles ready')).toBeVisible({ timeout });
    // The two status boxes have no distinguishing attribute in the Cypress source
    await expect(page.locator('div.fleet-status').nth(0)).toHaveText(
      new RegExp(`\\s*${escapeRegExp(bundles)}\\s+Bundles\\s+ready\\s*`),
      { timeout },
    );
  }

  if (resources) {
    await expect(page.getByText('Resources ready')).toBeVisible({ timeout });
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
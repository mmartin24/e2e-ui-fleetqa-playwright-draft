// Ported from fleet-e2e commands.ts.

import fs from 'node:fs';
import nodePath from 'node:path';

import { Page, expect } from '@playwright/test';
import { supportsAppBundles } from './env';
import {
  continuousDeliveryMenuSelection,
  fleetNamespaceToggle,
  accesMenuSelection,
  nameSpaceMenuToggle,
} from './nav';
import { clickButton, typeValue, escapeRegExp, containsText } from './ui';
import { verifyTableRow, deleteAll, filterInSearchBox } from './table';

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
  } = opts;

  await continuousDeliveryMenuSelection(page);
  await clickCreateGitRepo(page, local);
  await typeValue(page, 'Name', repoName);
  await clickButton(page, 'Next');
  await typeValue(page, 'Repository URL', repoUrl);
  if (branch) {
    await typeValue(page, 'Branch Name', branch);
  }
  // TODO(bp): editConfig, revision, auth, deployToTarget, targetClusterName, allowedTargetNamespace, keepResources, correctDrift not ported yet
  if (path) {
    await addPathOnGitRepoCreate(page, path);
  }
  if (path2) {
    await addPathOnGitRepoCreate(page, path2, 1);
  }
  await clickButton(page, 'Next');
  await clickButton(page, 'Next');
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
// Ported from p0_fleet.spec.ts FLEET-145, 146, 148 (Qase 145, 146, 148).
// FLEET-147 skipped (requires cy.exec and a GitHub token).

import { test, expect } from '@playwright/test';
import { addFleetGitRepo, checkGitRepoStatus, deleteAllFleetRepos, verifyJobDeleted } from '../../helpers/fleet';
import { clickButton, containsText } from '../../helpers/ui';
import { verifyTableRow, filterInSearchBox, open3dotsMenu } from '../../helpers/table';
import { accesMenuSelection, nameSpaceMenuToggle } from '../../helpers/nav';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await deleteAllFleetRepos(page);
});

test.describe('Test Fleet job cleanup', { tag: ['@p0', '@pr-tests'] }, () => {
  const repoUrl = 'https://github.com/rancher/fleet-test-data/';
  const branch = 'master';
  const path = 'qa-test-apps/nginx-app';

  test('FLEET-145: Test Fleet job cleanup @p0 @fleet-145', { tag: '@fleet-145' }, async ({ page }) => {
    const repoName = 'local-145-test-job-cleanup';

    await addFleetGitRepo(page, { repoName, repoUrl, branch, path, local: true });
    await clickButton(page, 'Create');
    await verifyTableRow(page, 0, 'Active', '1/1');

    // Check jobs on recent events tab
    await checkGitRepoStatus(page, repoName, '1 / 1', '1 / 1');
    await verifyJobDeleted(page, repoName);
  });

  test('FLEET-146: Test Fleet job clean-up works with Force Update @p0 @fleet-146', { tag: '@fleet-146' }, async ({ page }) => {
    const repoName = 'local-146-test-job-cleanup';

    await addFleetGitRepo(page, { repoName, repoUrl, branch, path, local: true });
    await clickButton(page, 'Create');
    await verifyTableRow(page, 0, 'Active', '1/1');

    // Force update
    await open3dotsMenu(page, repoName, 'Force Update');

    // Verify table row still Active (replaces cy.wait(2000) — verifyTableRow polls)
    await verifyTableRow(page, 0, 'Active', '1/1');

    // Check job deletion on recent events tab
    await checkGitRepoStatus(page, repoName, '1 / 1', '1 / 1');
    await verifyJobDeleted(page, repoName);
  });

  test('FLEET-148: Test Fleet job clean-up with unsuccessful job is not deleted @p0 @fleet-148', { tag: '@fleet-148' }, async ({ page }) => {
    const repoName = 'local-148-test-unsuscessful-job-is-not-deleted';
    const badPath = 'qa-test-apps/nginx-app-bad-path';

    await addFleetGitRepo(page, { repoName, repoUrl, branch, path: badPath, local: true });
    await clickButton(page, 'Create');
    await verifyTableRow(page, 0, /Git Updating|Error/, '0/0');

    await page.locator('td.col-link-detail a').filter({ hasText: containsText(repoName) }).first().click(); // .first(): cy.contains returns the first match

    // Click "Recent Events" tab inside the tab list
    await page.locator('ul[role="tablist"]').getByText(containsText('Recent Events')).click();

    // 2 events expected (weakened: Cypress uses .should('have.length', 2))
    await expect(
      page.locator(
        'section#events table tbody tr, section[data-testid="tab-panel-events"] table tbody tr',
      ),
    ).toHaveCount(2, { timeout: 20_000 });

    // 2 events expected
    // .first(): cy.contains returns the first match
    await expect(page.getByText(containsText('GotNewCommit')).first()).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(containsText('GitJob was created')).first()).toBeVisible({ timeout: 20_000 });

    // Verify job deletion event did NOT happen
    await expect(
      page.locator('section#events table, section[data-testid="tab-panel-events"] table')
        .getByText(containsText('job deletion triggered because job succeeded')),
    ).toHaveCount(0);

    // Check job exists and it is NOT deleted
    await accesMenuSelection(page, 'local', 'Workloads', 'Jobs');
    await nameSpaceMenuToggle(page, 'All Namespaces');
    await filterInSearchBox(page, repoName);
    // The repoName row should still be visible (job not deleted)
    await expect(page.locator('table > tbody > tr').getByText(containsText(repoName)).first()).toBeVisible(); // .first(): cy.contains returns the first match
  });
});
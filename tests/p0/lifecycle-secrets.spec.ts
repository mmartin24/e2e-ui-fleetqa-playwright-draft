// Ported from p0_fleet.spec.ts FLEET-172 (Qase 172).

import { test, expect } from '@playwright/test';
import { addFleetGitRepo, deleteAllFleetRepos } from '../../helpers/fleet';
import { clickButton, containsText } from '../../helpers/ui';
import { verifyTableRow, filterInSearchBox, open3dotsMenu } from '../../helpers/table';
import { accesMenuSelection, nameSpaceMenuToggle } from '../../helpers/nav';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await deleteAllFleetRepos(page);
});

test.describe('Test lifecycle secrets', { tag: ['@p0'] }, () => {
  test('FLEET-172: Test gitjob can store helm values in secret @p0 @fleet-172', { tag: '@fleet-172' }, async ({ page }) => {
    const repoName = 'simple-chart-secret';
    const repoUrl = 'https://github.com/rancher/fleet-test-data/';
    const branch = 'master';
    const path = 'simple-chart';

    // Deploy Gitrepo
    await addFleetGitRepo(page, { repoName, repoUrl, branch, path, local: true });
    await clickButton(page, 'Create');
    await verifyTableRow(page, 0, 'Active', '1/1');

    // Confirm cabundle secret is created
    await accesMenuSelection(page, 'local', 'Storage', 'Secrets');
    await nameSpaceMenuToggle(page, 'All Namespaces');

    // Verify values in bundle-deployments
    await filterInSearchBox(page, repoName);
    await open3dotsMenu(page, 'fleet.cattle.io/bundle-deployment/v1alpha1', 'Edit YAML');
    // .first(): cy.contains returns the first match
    await expect(page.getByText(containsText('stagedValues: eyJuYW1lIjoiZXhhbXBsZS12YWx1ZSJ9')).first()).toBeVisible();
    // .first(): cy.contains returns the first match
    await expect(page.getByText(containsText('values: eyJuYW1lIjoiZXhhbXBsZS12YWx1ZSJ9')).first()).toBeVisible();
    // .first(): cy.contains returns the first match
    await clickButton(page, 'Cancel');

    // Verify values in bundle
    await filterInSearchBox(page, repoName);
    await open3dotsMenu(page, 'fleet.cattle.io/bundle-values/v1alpha1', 'Edit YAML');
    // .first(): cy.contains returns the first match
    await expect(page.getByText(containsText('values.yaml: eyJuYW1lIjoiZXhhbXBsZS12YWx1ZSJ9')).first()).toBeVisible();
    await clickButton(page, 'Cancel');
  });
});
// Ported from p0_fleet.spec.ts FLEET-62 (Qase 62).

import { test, expect } from '@playwright/test';
import { addFleetGitRepo, checkGitRepoStatus, deleteAllFleetRepos } from '../../helpers/fleet';
import { verifyTableRow } from '../../helpers/table';
import { clickButton, containsText } from '../../helpers/ui';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await deleteAllFleetRepos(page);
});

test.describe('Test Fleet deployment on PUBLIC repos', { tag: ['@p0', '@pr-tests'] }, () => {
  test('FLEET-62: Deploy application to local cluster @p0 @fleet-62', { tag: '@fleet-62' }, async ({ page }) => {
    const repoName = 'local-cluster-fleet-62';
    const branch = 'master';
    const path = 'simple';
    const repoUrl = 'https://github.com/rancher/fleet-examples';

    await addFleetGitRepo(page, { repoName, repoUrl, branch, path, local: true });

    // Adding check validate "Edit as Yaml" works
    await clickButton(page, 'Edit as YAML');
    await expect(page.locator('main').getByText(containsText('apiVersion: fleet.cattle.io/v1alpha1')).first()).toBeVisible();
    // .first(): Cypress cy.contains returns first match

    await clickButton(page, 'Create');
    await checkGitRepoStatus(page, repoName, '1 / 1', '6 / 6');

    await verifyTableRow(page, 1, 'Service', 'frontend');
    await verifyTableRow(page, 3, 'Service', 'redis-master');
    await verifyTableRow(page, 5, 'Service', 'redis-slave');

    await deleteAllFleetRepos(page);
  });
});
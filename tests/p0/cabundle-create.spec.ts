// Ported from p0_fleet.spec.ts FLEET-142 (Qase 142).
// The Cypress `before` hook that rewrites the known-hosts configmap is
// intentionally omitted: this port changes no known-hosts data, so the hook
// and fixture are unnecessary.

import { test, expect } from '@playwright/test';
import { addFleetGitRepo, deleteAllFleetRepos } from '../../helpers/fleet';
import { accesMenuSelection, nameSpaceMenuToggle } from '../../helpers/nav';
import { filterInSearchBox, verifyTableRow } from '../../helpers/table';
import { clickButton, containsText } from '../../helpers/ui';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await deleteAllFleetRepos(page);
});

test.describe('Test Fleet can create cabundle secrets', { tag: ['@p0', '@fleet-142'] }, () => {
  test('FLEET-142: Test Fleet can create cabundle secrets @p0 @fleet-142', { tag: '@fleet-142' }, async ({ page }) => {
    const repoName = 'local-142-test-bundle-secrets';
    const repoUrl = 'https://github.com/rancher/fleet-examples';
    const branch = 'master';
    const path = 'simple';
    const tlsOption = 'Specify additional certificates to be accepted';
    const tlsCertificate = 'fixtures/cabundle-file.pem';

    await addFleetGitRepo(page, { repoName, repoUrl, branch, path, tlsOption, tlsCertificate, local: true });
    await clickButton(page, 'Create');
    await verifyTableRow(page, 0, 'Active', '1/1');
    await accesMenuSelection(page, 'local', 'Storage', 'Secrets');
    await nameSpaceMenuToggle(page, 'All Namespaces');
    await filterInSearchBox(page, repoName + '-cabundle');
    await verifyTableRow(page, 0, 'Active', repoName + '-cabundle');

    // Delete repo and confirm cabundle secret is deleted
    await deleteAllFleetRepos(page);
    await accesMenuSelection(page, 'local', 'Storage', 'Secrets');
    await expect(page.locator('tr.main-row').filter({ hasText: containsText('-cabundle') })).toHaveCount(0);
  });
});
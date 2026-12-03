// Ported from p0_fleet.spec.ts FLEET-144 (Qase 144).

import { test, expect } from '@playwright/test';
import { addFleetGitRepo, deleteAllFleetRepos } from '../../helpers/fleet';
import { accesMenuSelection, nameSpaceMenuToggle } from '../../helpers/nav';
import { filterInSearchBox, verifyTableRow } from '../../helpers/table';
import { clickButton, containsText } from '../../helpers/ui';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await deleteAllFleetRepos(page);
});

test.describe('Test cabundle secrets are not created without TLS certificate', { tag: ['@p0', '@fleet-144'] }, () => {
  test('FLEET-144: Test cabundle secrets are not created without TLS certificate @p0 @fleet-144', { tag: '@fleet-144' }, async ({ page }) => {
    const repoName = 'local-144-test-cabundle-secrets-not-created';
    const repoUrl = 'https://github.com/rancher/fleet-examples';
    const branch = 'master';
    const path = 'simple';

    await addFleetGitRepo(page, { repoName, repoUrl, branch, path, local: true });
    await clickButton(page, 'Create');
    await verifyTableRow(page, 0, 'Active', '1/1');
    await accesMenuSelection(page, 'local', 'Storage', 'Secrets');
    await nameSpaceMenuToggle(page, 'All Namespaces');
    await filterInSearchBox(page, repoName + '-cabundle');
    await expect(page.getByText(containsText('There are no rows which match your search query.'))).toBeVisible();
  });
});
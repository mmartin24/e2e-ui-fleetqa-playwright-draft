// Ported from p0_fleet.spec.ts FLEET-168 (Qase 168).

import { test, expect } from '@playwright/test';
import { accesMenuSelection, nameSpaceMenuToggle } from '../../helpers/nav';
import { filterInSearchBox, open3dotsMenu } from '../../helpers/table';
import { containsText } from '../../helpers/ui';
import { deleteAllFleetRepos } from '../../helpers/fleet';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await deleteAllFleetRepos(page);
});

test.describe('Test Fleet known-hosts default configmap', { tag: ['@p0', '@fleet-168'] }, () => {
  test('FLEET-168: Verify Fleet default known-host is set on configmap @p0 @fleet-168', { tag: '@fleet-168' }, async ({ page }) => {
    await accesMenuSelection(page, 'local', 'Storage', 'ConfigMaps');
    await nameSpaceMenuToggle(page, 'All Namespaces');
    await filterInSearchBox(page, 'known-hosts');
    await open3dotsMenu(page, 'known-hosts', 'Edit YAML');
    // .first(): Cypress cy.contains returns the first match
    await expect(page.getByText(containsText('ssh-rsa')).first()).toBeVisible();
  });
});
// Ported from p0_fleet.spec.ts FLEET-150 (Qase 150).
// Ref: https://github.com/rancher/fleet/issues/2783

import { test, expect } from '@playwright/test';
import { addFleetGitRepo, deleteAllFleetRepos } from '../../helpers/fleet';
import { clickButton, containsText } from '../../helpers/ui';
import { verifyTableRow, filterInSearchBox } from '../../helpers/table';
import { accesMenuSelection, nameSpaceMenuToggle } from '../../helpers/nav';
import { getYamlEditorValue, scrollYamlEditorTo } from '../../helpers/yaml';
import { rancherVersion } from '../../helpers/env';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await deleteAllFleetRepos(page);
});

test.describe('Test GitJob tolerations', { tag: ['@p0', '@fleet-150'] }, () => {
  test('FLEET-150: Test GitJob tolerates cloud provider "uninitialized" taint @p0 @fleet-150', { tag: '@fleet-150' }, async ({ page }) => {
    const repoName = 'local-150-gitjob-cloudprovider-toleration';
    const repoUrl = 'https://github.com/rancher/fleet-test-data/';
    const branch = 'master';
    // Bad path keeps the (unsuccessful) Job around; successful Jobs are deleted immediately.
    const path = 'qa-test-apps/nginx-app-bad-path';
    const cloudProviderToleration = 'node.cloudprovider.kubernetes.io/uninitialized';

    await addFleetGitRepo(page, { repoName, repoUrl, branch, path, local: true });
    await clickButton(page, 'Create');
    await verifyTableRow(page, 0, /Git Updating|Error/, '0/0');

    // Open the Job created by GitJob
    await accesMenuSelection(page, 'local', 'Workloads', 'Jobs');
    await nameSpaceMenuToggle(page, 'All Namespaces');
    await filterInSearchBox(page, repoName);
    await verifyTableRow(page, 0, /Active|Running|Failed|Error/, repoName);

    // Open the Job's YAML. From 2.12 onwards the detail page exposes
    // 'Show Configuration' + a YAML tab; 2.11 has neither, so fall back to the
    // list 3-dot action ('Edit YAML' / 'View YAML' depending on edit permission).
    if (/\/2\.11/.test(rancherVersion())) {
      // Cypress used click({ force: true }) here; plain click first, force only if an overlay blocks it on 2.11 (branch not exercised on 2.16).
      // .first(): cy.contains returns the first match
      await page.locator('tr.main-row').filter({ hasText: containsText(repoName) }).first().locator('.icon.icon-actions').click();
      // .first(): cy.contains returns the first match
      await page.locator('.list-unstyled.menu li, [role="menuitem"]').filter({ hasText: /View YAML|Edit YAML/ }).first().click();
    } else {
      // Click the Name link; 2.16's query box also contains the filter text.
      // .first(): cy.contains returns the first match
      await page.locator('td.col-link-detail a').filter({ hasText: containsText(repoName) }).first().click();
      await clickButton(page, 'Show Configuration');
      // .first(): cy.contains returns the first match
      await page.locator('[data-testid="btn-yaml-tab"]').filter({ hasText: containsText('YAML') }).first().click();
    }

    // Existence: read the full document (getYamlEditorValue) since CodeMirror only renders
    // the visible lines. Assert on booleans so the whole YAML is not logged.
    const yamlText = await getYamlEditorValue(page);
    expect(
      yamlText.includes(cloudProviderToleration),
      `GitJob's Job should tolerate the "${cloudProviderToleration}" taint`,
    ).toBe(true);
    expect(yamlText.includes('NoSchedule'), 'Toleration should use the "NoSchedule" effect').toBe(true);

    // Visibility: scroll the toleration line into view and confirm it renders.
    await scrollYamlEditorTo(page, cloudProviderToleration);
    // .first(): cy.contains returns the first match
    const tolerationLocator = page.locator('.CodeMirror, .cm-editor').getByText(containsText(cloudProviderToleration)).first();
    await tolerationLocator.scrollIntoViewIfNeeded();
    await expect(tolerationLocator).toBeVisible();
  });
});
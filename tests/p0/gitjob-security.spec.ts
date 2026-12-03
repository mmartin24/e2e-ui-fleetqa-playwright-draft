// Ported from p0_fleet.spec.ts FLEET-160 (Qase 160).

import { test, expect } from '@playwright/test';
import { accesMenuSelection } from '../../helpers/nav';
import { filterInSearchBox, verifyTableRow } from '../../helpers/table';
import { clickButton, containsText } from '../../helpers/ui';
import { rancherAtLeast, rancherVersion } from '../../helpers/env';
import { deleteAllFleetRepos } from '../../helpers/fleet';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await deleteAllFleetRepos(page);
});

test.describe('Test GitJob security context', { tag: ['@p0', '@pr-tests'] }, () => {
  test('FLEET-160: Test GitJob pod security context @p0 @fleet-160', { tag: '@fleet-160' }, async ({ page }) => {
    // Navigate to Pods list
    await accesMenuSelection(page, 'local', 'Workloads', 'Pods');

    // Filter for gitjob pods
    await filterInSearchBox(page, 'gitjob');
    await verifyTableRow(page, 0, 'Running', 'gitjob');

    // Click the Name link to open pod detail (2.16's query box also contains the filter text)
    await page.locator('td.col-link-detail a').filter({ hasText: containsText('gitjob') }).first().click();
    // .first(): cy.contains returns the first match

    // Open the Config tab
    await clickButton(page, 'Config');

    // 2.16 reorganized Security Context from a button that reveals fields inside
    // section#container-0 into a directly navigable side-tab.
    if (rancherAtLeast(16)) {
      await page.getByText(containsText('Security Context')).first().click();
      // .first(): cy.contains returns the first match
    } else {
      await page.locator('section#container-0').locator('[data-testid="btn-securityContext"]').click();
    }

    // 2.14+ renders these as Checkboxes (aria-checked); 2.12/2.13 used radio groups.
    if (/\/2\.(1[4-9]|[2-9][0-9])/.test(rancherVersion())) {
      // Check Run as Non-Root
      // .first(): jQuery .attr() in Cypress reads the first matched element
      await expect(page.locator('[data-testid="input-security-runasNonRoot"] [role="checkbox"]').first()).toHaveAttribute(
        'aria-checked', 'false',
      );

      // Check Privilege Escalation
      // .first(): jQuery .attr() in Cypress reads the first matched element
      await expect(page.locator('[data-testid="input-security-allowPrivilegeEscalation"] [role="checkbox"]').first()).toHaveAttribute(
        'aria-checked', 'false',
      );

      // Check Read Only Root File System
      // .first(): jQuery .attr() in Cypress reads the first matched element
      await expect(page.locator('[data-testid="input-security-readOnlyRootFilesystem"] [role="checkbox"]').first()).toHaveAttribute(
        'aria-checked', 'true',
      );
    } else {
      // Check Run as Non-Root
      // .first(): jQuery .attr() in Cypress reads the first matched element
      await expect(page.locator('input[name="runasNonRoot"]:checked').first()).toHaveValue('false');

      // Check Privilege Escalation
      // .first(): jQuery .attr() in Cypress reads the first matched element
      await expect(page.locator('input[name="allowPrivilegeEscalation"]:checked').first()).toHaveValue('false');

      // Check Read Only Root File System
      // .first(): jQuery .attr() in Cypress reads the first matched element
      await expect(page.locator('input[name="readOnlyRootFilesystem"]:checked').first()).toHaveValue('true');
    }

    // Check Drop Capabilities
    await expect(
      page.locator('[data-testid="input-security-drop"] .labeled-select .v-select span.vs__selected').first(),
    ).toHaveText('ALL');
    // .first(): cy.contains returns the first match
  });
});
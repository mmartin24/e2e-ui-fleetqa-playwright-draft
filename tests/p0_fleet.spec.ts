// Ports: Cypress p0_fleet.spec.ts
// FLEET ids covered: 2, 3, 4, 6, 7, 98, 142, 144, 145, 146, 148, 150, 160, 168, 172, 191
// Deviations: 142 without the Cypress `before` hook that rewrites known-hosts; 144 without the Cypress `before` hook that patches rancher-config; 147 dropped (requires cy.exec + GitHub token)

import { test, expect } from '@playwright/test';
import { accesMenuSelection, addFleetGitRepo, checkApplicationStatus, checkGitRepoStatus, clickButton, containsText, deleteAllFleetRepos, fleetNamespaceToggle, filterInSearchBox, getYamlEditorValue, nameSpaceMenuToggle, open3dotsMenu, rancherAtLeast, rancherVersion, scrollYamlEditorTo, verifyJobDeleted, verifyTableRow } from '../support/commands';

// Module-level constants for private repo tests (ported from Cypress p0_fleet.spec.ts lines 18-22).
// Renamed to avoid clashing with locally-scoped constants in the existing FLEET-62 test.
const appNameNginx = 'nginx-keep';
const clusterNameDs = 'imported-0';
const branchNginx = 'main';
const pathNginx = 'nginx';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await deleteAllFleetRepos(page);
});

// ========== FLEET-62 ==========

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

// ========== FLEET-142 ==========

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

// ========== FLEET-144 ==========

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

// ========== FLEET-145, 146, 148 ==========

test.describe('Test Fleet job cleanup', { tag: ['@p0', '@pr-tests'] }, () => {
  const repoUrlJobCleanup = 'https://github.com/rancher/fleet-test-data/';
  const branchJobCleanup = 'master';
  const pathJobCleanup = 'qa-test-apps/nginx-app';

  test('FLEET-145: Test Fleet job cleanup @p0 @fleet-145', { tag: '@fleet-145' }, async ({ page }) => {
    const repoName = 'local-145-test-job-cleanup';

    await addFleetGitRepo(page, { repoName, repoUrl: repoUrlJobCleanup, branch: branchJobCleanup, path: pathJobCleanup, local: true });
    await clickButton(page, 'Create');
    await verifyTableRow(page, 0, 'Active', '1/1');

    // Check jobs on recent events tab
    await checkGitRepoStatus(page, repoName, '1 / 1', '1 / 1');
    await verifyJobDeleted(page, repoName);
  });

  test('FLEET-146: Test Fleet job clean-up works with Force Update @p0 @fleet-146', { tag: '@fleet-146' }, async ({ page }) => {
    const repoName = 'local-146-test-job-cleanup';

    await addFleetGitRepo(page, { repoName, repoUrl: repoUrlJobCleanup, branch: branchJobCleanup, path: pathJobCleanup, local: true });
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

    await addFleetGitRepo(page, { repoName, repoUrl: repoUrlJobCleanup, branch: branchJobCleanup, path: badPath, local: true });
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

// ========== FLEET-150 ==========

test.describe('Test GitJob tolerations', { tag: ['@p0', '@fleet-150'] }, () => {
  test('FLEET-150: Test GitJob tolerates cloud provider "uninitialized" taint @p0 @fleet-150', { tag: '@fleet-150' }, async ({ page }) => {
    const repoName = 'local-150-gitjob-cloudprovider-toleration';
    const repoUrlGitjob = 'https://github.com/rancher/fleet-test-data/';
    const branchGitjob = 'master';
    // Bad path keeps the (unsuccessful) Job around; successful Jobs are deleted immediately.
    const pathGitjob = 'qa-test-apps/nginx-app-bad-path';
    const cloudProviderToleration = 'node.cloudprovider.kubernetes.io/uninitialized';

    await addFleetGitRepo(page, { repoName, repoUrl: repoUrlGitjob, branch: branchGitjob, path: pathGitjob, local: true });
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

// ========== FLEET-160 ==========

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
    ).toContainText('ALL');
    // .first(): cy.contains returns the first match
  });
});

// ========== FLEET-168 ==========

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

// ========== FLEET-172 ==========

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

// ========== FLEET-6, 7, 98 (HTTP auth) and FLEET-191 ==========

test.describe('Test Fleet deployment on PRIVATE repos with HTTP auth', { tag: ['@p0', '@pr-tests'] }, () => {
  const gitAuthType = 'http';
  const repoTestData = [
    { qase_id: 6, provider: 'GitLab', repoUrl: 'https://gitlab.com/fleetqa/fleet-qa-examples.git', needsUser: false },
    { qase_id: 7, provider: 'Gh', repoUrl: 'https://github.com/fleetqa/fleet-qa-examples.git', needsUser: true },
    { qase_id: 98, provider: 'Azure', repoUrl: 'https://dev.azure.com/fleetqateam/fleet-qa-examples/_git/fleet-qa-examples', needsUser: true },
  ];

  const httpFixmeReasons: Record<number, string> = {
    6: 'GitLab rejects the HTTP credential (HTTP Basic: Access denied); same result in Cypress on 2026-12-04. Refresh the GitLab token.',
    98: 'Azure PAT expired ("The Personal Access Token used has expired"). Refresh AZURE_PRIVATE_PWD.',
  };

  repoTestData.forEach(({ qase_id, provider, repoUrl, needsUser }) => {
    test(
      `FLEET-${qase_id}: Test to install "NGINX" app using "HTTP" auth on "${provider}" PRIVATE repository @p0 @fleet-${qase_id}`,
      { tag: [`@fleet-${qase_id}`] },
      async ({ page }) => {
        const repoName = `default-cluster-fleet-${qase_id}`;

        test.fixme(qase_id in httpFixmeReasons, httpFixmeReasons[qase_id] ?? '');

        const userVar = process.env[`${provider.toUpperCase()}_PRIVATE_USER`] ?? '';
        const pwdVar = process.env[`${provider.toUpperCase()}_PRIVATE_PWD`] ?? '';

        if (needsUser) { test.skip(!userVar, `missing ${provider.toUpperCase()}_PRIVATE_USER`); }
        test.skip(!pwdVar, `missing ${provider.toUpperCase()}_PRIVATE_PWD`);

        await fleetNamespaceToggle(page, 'fleet-default');
        await addFleetGitRepo(page, {
          repoName,
          repoUrl,
          branch: branchNginx,
          path: pathNginx,
          gitAuthType,
          userOrPublicKey: userVar || undefined,
          pwdOrPrivateKey: pwdVar,
        });
        await clickButton(page, 'Create');
        await checkGitRepoStatus(page, repoName, '1 / 1');
        await checkApplicationStatus(page, appNameNginx, clusterNameDs);
        await deleteAllFleetRepos(page);
      },
    );
  });

  // FLEET-191: use only private token (no user), skip on Rancher 2.11
  if (!/\/2\.11/.test(rancherVersion())) {
    test(
      'FLEET-191: Test Fleet can be deployed in private Github repo using solely private token @p0 @fleet-191',
      { tag: '@fleet-191' },
      async ({ page }) => {
        const repoName = '191-test-private-gh-only-token';
        const repoUrl = 'https://github.com/fleetqa/fleet-qa-examples.git';
        const pwdVar = process.env['GH_PRIVATE_PWD'] ?? '';

        test.skip(!pwdVar, 'missing GH_PRIVATE_PWD');

        await addFleetGitRepo(page, {
          repoName,
          repoUrl,
          branch: branchNginx,
          path: pathNginx,
          gitAuthType,
          pwdOrPrivateKey: pwdVar,
          local: true,
        });
        await clickButton(page, 'Create');
        await checkGitRepoStatus(page, repoName, '1 / 1');
        await deleteAllFleetRepos(page);
      },
    );
  }
});

// ========== FLEET-2, 3, 4 (SSH auth) ==========

test.describe('Test Fleet deployment on PRIVATE repos with SSH auth', { tag: ['@p0'] }, () => {
  const gitAuthType = 'ssh';
  const repoTestData = [
    { qase_id: 2, provider: 'GitLab', repoUrl: 'git@gitlab.com:fleetqa/fleet-qa-examples.git' },
    { qase_id: 3, provider: 'Bitbucket', repoUrl: 'git@bitbucket.org:fleetqa-bb/fleet-qa-examples.git' },
    { qase_id: 4, provider: 'Github', repoUrl: 'git@github.com:fleetqa/fleet-qa-examples.git' },
  ];

  const sshFixmeReasons: Record<number, string> = {
    3: 'Bitbucket moved its SSH host; bitbucket.org no longer accepts SSH. Use git@ssh.bitbucket.org URL (check repo path).',
  };

  repoTestData.forEach(({ qase_id, provider, repoUrl }) => {
    test(
      `FLEET-${qase_id}: Test to install "NGINX" app using "SSH" auth on "${provider}" PRIVATE repository @p0 @fleet-${qase_id}`,
      { tag: [`@fleet-${qase_id}`] },
      async ({ page }) => {
        test.fixme(qase_id in sshFixmeReasons, sshFixmeReasons[qase_id] ?? '');

        test.skip(!process.env['RSA_PUBLIC_KEY_QA'], 'missing RSA_PUBLIC_KEY_QA');
        test.skip(!process.env['RSA_PRIVATE_KEY_QA'], 'missing RSA_PRIVATE_KEY_QA');

        const repoName = `default-cluster-fleet-${qase_id}`;

        await fleetNamespaceToggle(page, 'fleet-default');
        await addFleetGitRepo(page, {
          repoName,
          repoUrl,
          branch: branchNginx,
          path: pathNginx,
          gitAuthType,
          userOrPublicKey: process.env['RSA_PUBLIC_KEY_QA'],
          pwdOrPrivateKey: process.env['RSA_PRIVATE_KEY_QA'],
        });
        await clickButton(page, 'Create');
        await verifyTableRow(page, 0, 'Active');
        // Cypress: cy.contains('0/0', { timeout: 20000 }).should('not.exist')
        // Replaced with explicit count assertion per Playwright rules
        await expect(page.getByText(containsText('0/0'))).toHaveCount(0, { timeout: 20_000 });

        await checkGitRepoStatus(page, repoName, '1 / 1');
        await checkApplicationStatus(page, appNameNginx, clusterNameDs);
        await deleteAllFleetRepos(page);
      },
    );
  });
});
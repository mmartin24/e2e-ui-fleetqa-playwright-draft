# Blueprints

Owner of this file: orchestrator. Workers read their own blueprint only.
Status values: OPEN, DISPATCHED, REVIEW, PASS, FAIL.

## Common worker rules (apply to every blueprint)

- Work only in `/home/mmartin/work/suse/repos/manuel/e2e-ui-fleetqa-playwright-draft`.
- Touch only the files listed in the blueprint. Any other file is a violation.
- NEVER run `git add`, `git commit`, `git push`, `git merge`, `git rebase`, `git tag`, `git checkout`, `git reset`, `git stash`, `git restore`, `git clean`. NEVER write to GitHub. Read-only git is allowed.
- NEVER install anything not listed in the blueprint. NEVER use sudo.
- Banned in code: `waitForTimeout`, `.first()` without a comment saying why, `nth-child`, `test.only`, `page.pause()`.
- Locator order: `data-testid`, then role, then text.
- If the blueprint is ambiguous or a command fails twice, STOP and report. Do not guess, do not widen scope.
- Each command has a 5 minute limit. Longer: stop and report.
- Final report template, max 40 lines:

```
BP: <id>
Files changed: <list>
Acceptance command: <exact>
Output (last 30 lines, verbatim): <paste>
Deviations from blueprint: <none | list>
Blockers: <none | list>
```

## Review rule

Two independent reviewers per blueprint, read-only: `helmcode/glm5.3-flash` and `helmcode/deepseek-v4-flash`. Each gets blueprint + diff + acceptance output. Verdict format, one line per fail: `path:line: <severity>: <problem>.` or `PASS`. Any FAIL from either goes back to qwen3.6 as a delta list. Orchestrator gates only.

## Phase 1: bootstrap

### BP-00 opencode.json (project-local MCP)
Status: OPEN
Files: `opencode.json` (new)
Content, exactly:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "servers": {
      "playwright": {
        "type": "local",
        "command": ["npx", "-y", "@playwright/mcp@latest", "--headless", "--isolated", "--viewport-size=1596,954", "--test-id-attribute=data-testid", "--ignore-https-errors", "--ignore-roots", "--output-dir=.mcp-out"],
        "cwd": ".",
        "timeout": { "startup": 60000 }
      }
    }
  }
}
```

Accept: `python3 -c "import json;json.load(open('opencode.json'));print('ok')"`
Expect: `ok`

### BP-01 package.json and dependencies
Status: OPEN
Files: `package.json`, `package-lock.json` (generated), `node_modules/` (gitignored)
Steps:
1. `npm init -y`, then set `name` to `e2e-ui-fleetqa-playwright`, `private` to `true`, `description` to `Fleet UI e2e, Playwright POC`, remove `main`.
2. Scripts: `"test": "playwright test"`, `"test:p0": "playwright test tests/p0"`, `"typecheck": "tsc --noEmit"`, `"report": "playwright show-report reports/html"`.
3. `npm install -D @playwright/test dotenv typescript @types/node`. Nothing else.
Accept: `npx playwright --version && npx tsc --version`
Expect: both print a version.

### BP-01b chromium browser
Status: OPEN (after BP-01)
Files: none (installs into `~/.cache/ms-playwright`)
Steps: `npx playwright install chromium`. No `--with-deps`, no sudo.
Accept: `ls ~/.cache/ms-playwright`
Expect: a `chromium-*` directory is listed.
If the browser later fails to launch for missing system libraries: STOP and report. Do not install system packages.

### BP-02 tsconfig.json
Status: OPEN
Files: `tsconfig.json` (new)
Content: `compilerOptions`: `target ES2022`, `module ESNext`, `moduleResolution Bundler`, `strict true`, `esModuleInterop true`, `skipLibCheck true`, `noEmit true`, `types ["node"]`. `include`: `["**/*.ts"]`. `exclude`: `["node_modules", "reports", "test-results"]`.
Accept: `python3 -c "import json;json.load(open('tsconfig.json'));print('ok')"`
Expect: `ok`

### BP-03 .gitignore and .env.example
Status: OPEN
Files: `.gitignore`, `.env.example` (new)
`.gitignore` lines: `node_modules/`, `playwright/.auth/`, `test-results/`, `reports/`, `.mcp-out/`, `.env`, `*.log`.
`.env.example` lines, values empty except the URL placeholder: `RANCHER_URL=https://<host>.nip.io`, `RANCHER_USER=admin`, `RANCHER_PASSWORD=`, `RANCHER_VERSION=`.
Accept: `grep -c . .gitignore .env.example`
Expect: `.gitignore:7`, `.env.example:4`

### BP-04 playwright.config.ts
Status: OPEN (after BP-01, BP-02)
Files: `playwright.config.ts` (new)
Requirements:
- `import 'dotenv/config'` first line.
- `testDir: './tests'`, `fullyParallel: false`, `workers: 1`, `retries: 1`, `timeout: 300_000`, `expect: { timeout: 10_000 }`, `forbidOnly: true`.
- `reporter`: `list`, `html` (`outputFolder: 'reports/html'`, `open: 'never'`), `junit` (`outputFile: 'reports/junit.xml'`).
- `outputDir: 'test-results'`.
- `use`: `baseURL: process.env.RANCHER_URL`, `viewport: { width: 1596, height: 954 }`, `actionTimeout: 10_000`, `navigationTimeout: 60_000`, `trace: 'retain-on-failure'`, `video: 'retain-on-failure'`, `screenshot: 'only-on-failure'`, `ignoreHTTPSErrors: true`, `testIdAttribute: 'data-testid'`.
- `projects`: `setup` with `testMatch: /auth\.setup\.ts/`; `chromium` using `devices['Desktop Chrome']` with `storageState: 'playwright/.auth/rancher.json'` and `dependencies: ['setup']`, `testIgnore: /auth\.setup\.ts/`.
Accept: `npx tsc --noEmit && npx playwright test --list 2>&1 | tail -5`
Expect: tsc no output; list runs without a config error (0 tests is fine at this point).

### BP-05 helpers/env.ts
Status: OPEN (after BP-02)
Files: `helpers/env.ts` (new)
Exports:
- `requireEnv(name: string): string` throws `Error('Missing env var: <name>')` when unset or empty.
- `rancherVersion(): string` returns `process.env.RANCHER_VERSION ?? ''`.
- `rancherAtLeast(minor: number): boolean` parses `/2.<minor>` out of `rancherVersion()` with the regex `/\/2\.(\d+)/` exactly as the Cypress helper does (examples that match: `head/2.16`, `prime/2.15.3`; examples that do NOT match and return false: `v2.16-head`, `2.16`); returns `false` for an empty or unparsable version, exactly like the Cypress helper (corrected 2026-12-03: the first draft said `true`, which contradicted the 1:1 port rule).
Port of the cypress helper `isRancherVersionAtLeast`: read it first at `/home/mmartin/work/suse/repos/fleet-e2e/tests/cypress/support/commands.ts` (grep `isRancherVersionAtLeast`) and match its semantics.
Accept: `npx tsc --noEmit`
Expect: no output.

### BP-06 tests/auth.setup.ts
Status: OPEN (after BP-04, BP-05)
Files: `tests/auth.setup.ts` (new)
Requirements:
- Uses `test as setup` and `expect` from `@playwright/test`; `requireEnv` from `../helpers/env`.
- One setup test named `authenticate`.
- Steps: `page.goto('/auth/login')`; fill `getByTestId('local-login-username')` with `RANCHER_USER`; fill `getByTestId('local-login-password')` with `RANCHER_PASSWORD`; start `page.waitForResponse` for `POST` url matching `/\/v[13]-public\/.*login$/` before clicking `getByTestId('login-submit')`; await the response; `expect(getByTestId('banner-title')).toContainText('Welcome to Rancher')`; `page.context().storageState({ path: 'playwright/.auth/rancher.json' })`.
- Source for the selectors: `tests/node_modules/@rancher-ecp-qa/cypress-library/index.ts` in `/home/mmartin/work/suse/repos/fleet-e2e`, command `login`. Add a header comment: logic ported from `@rancher-ecp-qa/cypress-library` (ISC).
Accept: `npx tsc --noEmit`
Expect: no output. (A live run needs a Rancher; done in BP-07.)

### BP-07 tests/smoke/login.spec.ts
Status: OPEN (after BP-06 and a live Rancher)
Files: `tests/smoke/login.spec.ts` (new)
Requirements: one test `logged in session reaches dashboard`: `page.goto('/')`, `expect(page.getByTestId('banner-title')).toContainText('Welcome to Rancher')` or the home page equivalent; tag `@smoke`.
Accept: `npx playwright test tests/smoke/login.spec.ts --project=chromium`
Expect: `1 passed` (plus 1 for setup). Needs `.env` filled by the owner.

### BP-06b first login and welcome modal (added 2026-12-03 after BP-07 live failure)
Status: OPEN
Cause found by orchestrator: a freshly deployed Rancher shows the first-login screen (password only, no username field, then terms and conditions). The Cypress suite handles it in `first_login_rancher.spec.ts` through `cypressLib.firstLogin()` and `closeWelcomeModalIfPresent`. The BP-07 worker reported "Rancher unreachable"; that was wrong, Rancher answers and the page rendered (see `test-results/*/error-context.md`).
Files: `tests/auth.setup.ts` (edit), `helpers/ui.ts` (new)
Requirements:
- `helpers/ui.ts` exports `closeWelcomeModalIfPresent(page: Page): Promise<void>`, port of the Cypress command of the same name in `fleet-e2e/tests/cypress/support/commands.ts` (grep it): returns immediately when `!rancherAtLeast(16)`; otherwise waits up to 10 seconds for `page.getByTestId('release-welcome')` to become visible; if it shows, clicks `getByTestId('release-welcome-close')` and expects `release-welcome` to be hidden; if it never shows, returns without error.
- `tests/auth.setup.ts`: after `page.goto('/auth/login')`, wait until either the text `your first time visiting Rancher` (`getByText`) or `getByTestId('local-login-username')` is visible (`locator.or(...)` then `waitFor`). 
  - First-login branch (port of `firstLogin` in `@rancher-ecp-qa/cypress-library`, index.ts around line 270): fill the password textbox (`getByRole('textbox', { name: 'Password' })`) with `RANCHER_PASSWORD`; click button `Log in with Local User`; click the terms checkbox by clicking `getByText(/By checking/)` with `position: { x: 5, y: 5 }` (Cypress used `click('left')`); click button `Continue`.
  - Normal branch: the existing username/password/login-response steps, unchanged.
  - Both branches then: `expect(getByTestId('banner-title')).toContainText('Welcome to Rancher')`, then `await closeWelcomeModalIfPresent(page)`, then save storage state.
- No `waitForTimeout`, no `.first()`.
Accept: `timeout 280 npx playwright test tests/smoke/login.spec.ts --project=chromium --retries=0`
Expect: `2 passed`. A second run of the same command (normal branch now) also gives `2 passed`.

## Phase 2, slice 1: FLEET-62 end to end

Rule: only the helpers FLEET-62 needs. Every helper is a 1:1 port of the Cypress command named in the blueprint (read it first, read-only, in `/home/mmartin/work/suse/repos/fleet-e2e/tests/cypress/support/commands.ts` and the library at `tests/node_modules/@rancher-ecp-qa/cypress-library/index.ts`). No `cy.wait` sleeps become `waitForTimeout`: replace each with a web-first assertion or locator wait. `.first()` is allowed ONLY where the Cypress command relied on `cy.contains` returning the first match, with a one-line comment saying so. Every exported helper takes `page: Page` as the first argument. Live Rancher: `https://192.168.1.40.nip.io`, `.env` already filled.
Reviewer scope reminder: `docs/` is orchestrator-owned and out of scope for reviewers.

### BP-08 supportsAppBundles in helpers/env.ts
Status: OPEN
Files: `helpers/env.ts` (edit, add only)
Add `export function supportsAppBundles(): boolean`: port of `supported_versions_212_and_above` in commands.ts lines 28-31. Same two regexes, tested against `rancherVersion()`. Empty version returns false.
Accept: `npx tsc --noEmit` exit 0.

### BP-09 helpers/nav.ts
Status: OPEN (after BP-08)
Files: `helpers/nav.ts` (new)
Exports, each a port of the Cypress command of the same name:
- `burgerMenuToggle(page)`: click `getByTestId('top-level-menu')` (library index.ts line ~119; Cypress timeout 12 s becomes `{ timeout: 12_000 }`).
- `accesMenu(page, menu)`: `page.getByText(menu)` click (library `accesMenu`, `cy.contains(menu).click()`; parity `.first()` allowed with comment).
- `accesMenuSelection(page, first = 'Continuous Delivery', second?, clickOption?)`: port of commands.ts `accesMenuSelection` (~line 647) including the 2.16 cluster-switcher branch, the `globalNavMenus` list, the side-nav regexp click and the final title check (`div.title` last non-empty). Replace `cy.wait(750)` and `cy.wait` sleeps with waiting for the menu item to be visible.
- `continuousDeliveryMenuSelection(page)`: port (~line 122), using `supportsAppBundles()` from `./env`.
- `fleetNamespaceToggle(page, toggleOption = 'local')`: port (~line 685). Cypress used `click({ force: true })`; in Playwright do NOT force unless a plain click fails, and then comment why.
Accept: `npx tsc --noEmit`

### BP-10 helpers/ui.ts additions
Status: OPEN (after BP-08)
Files: `helpers/ui.ts` (edit, add only; keep `closeWelcomeModalIfPresent` untouched)
Exports (ports from the library, index.ts ~lines 324-358, and commands.ts):
- `clickButton(page, label)`: `.btn` elements whose text matches the label (case sensitive, escape regex chars), visible only, click. `.first()` allowed with comment (Cypress `cy.contains` returns the first).
- `byLabel(page, label)`: returns the `input` locator belonging to the `.labeled-input` whose text starts with `label` (regex `^label`).
- `typeValue(page, label, value, noLabel = false)`: if `noLabel` the first argument is a CSS selector, else `byLabel`. Focus, clear, then type via `fill` (Cypress `.clear().type()`).
- `getBySel` is not needed: use `page.getByTestId` directly.
Accept: `npx tsc --noEmit`

### BP-11 helpers/table.ts
Status: OPEN (after BP-08)
Files: `helpers/table.ts` (new)
Exports and constants, ports of commands.ts:
- `noRowsMessages`, `noAppBundleOrGitRepoPresentMessages` (lines 20-30, same strings).
- `filterInSearchBox(page, text)` (~line 634): the three possible inputs `input.search-box, .search-box input, [data-testid="table-views-query"]`; clear, fill, blur. Replace the two sleeps with a visible wait.
- `verifyTableRow(page, rowNumber, expected1, expected2?, timeout = 60_000)` (~line 586): row locator `table > tbody > tr.main-row[data-testid="sortable-table-<n>-row"]`; whitespace-normalized text; `string` means includes, `RegExp` means match. Use `expect.poll` or `expect(row).toContainText` / `toHaveText` with the timeout. No `waitForTimeout`.
- `deleteSelectedRows(page)` (~line 700): port both branches (table-views `selection-actions` menu vs `.btn` Delete with ctrl key). Cypress `ctrlKey` click becomes `click({ modifiers: ['Control'] })`.
- `deleteAll(page, fleetCheck = true, textCheckTimeout = 30_000, confirmEmpty = true)` (~line 734): port all branches (table loaded check, select-all, delete, final empty message). The `if ($body.text().match('/Actions/'))` branch is a string pattern in the source that never matches; port it as dead code: do NOT port it, and note that in a comment.
Accept: `npx tsc --noEmit`

### BP-12 helpers/fleet.ts
Status: OPEN (after BP-09, BP-10, BP-11)
Files: `helpers/fleet.ts` (new)
Exports, ports of commands.ts:
- `clickCreateGitRepo(page, local?)` (~line 403), both version branches via `supportsAppBundles()`.
- `addPathOnGitRepoCreate(page, path, index = 0)` (~line 47).
- `addFleetGitRepo(page, opts)` (~line 203). Port ONLY the parameters `repoName, repoUrl, branch, path, path2, fleetNamespace = 'fleet-local', local = false`; the rest are out of scope for slice 1 (add later by a new blueprint). Port the `editConfig = false` path only; leave a `// TODO(bp): editConfig, auth, tls, deployTo...` comment listing what was left out. Calls `continuousDeliveryMenuSelection`, `clickCreateGitRepo`, `typeValue('Name')`, Next, `typeValue('Repository URL')`, `typeValue('Branch Name')`, path, Next, Next.
- `checkGitRepoStatus(page, repoName, bundles, resources, { timeout = 30_000, repoStatus = 'Active' } = {})` (~line 856): port exactly, including the click on `td.col-link-detail a`, the heading check, and the two `div.fleet-status` index checks (`.eq(0)` bundles, `.eq(1)` resources, `nth` allowed here with a comment: the two status boxes have no distinguishing attribute in the Cypress source).
- `deleteAllFleetRepos(page, namespaceName?)` (~line 790).
Accept: `npx tsc --noEmit`

### BP-13 tests/p0/deploy-public.spec.ts (FLEET-62)
Status: OPEN (after BP-12, live Rancher)
Files: `tests/p0/deploy-public.spec.ts` (new)
Source: p0_fleet.spec.ts lines 20-50 (`beforeEach` and the FLEET-62 test). Port 1:1:
- `test.beforeEach`: `page.goto('/')`, then `deleteAllFleetRepos(page)` (login comes from the setup project storage state).
- `test.describe('Test Fleet deployment on PUBLIC repos')` containing `test('FLEET-62: Deploy application to local cluster @p0 @fleet-62', ...)` with same repoName `local-cluster-fleet-62`, branch `master`, path `simple`, repoUrl `https://github.com/rancher/fleet-examples`, `local: true`.
- Steps as Cypress: addFleetGitRepo; click `Edit as YAML`; expect text `apiVersion: fleet.cattle.io/v1alpha1` visible; click `Create`; `checkGitRepoStatus(page, repoName, '1 / 1', '6 / 6')`; verifyTableRow rows 1 'Service' 'frontend', 3 'Service' 'redis-master', 5 'Service' 'redis-slave'; `deleteAllFleetRepos`.
- Header comment: ported from p0_fleet.spec.ts FLEET-62 (Qase 62).
Accept: `timeout 280 npx playwright test tests/p0 --project=chromium --retries=0`
Expect: `2 passed` (setup + FLEET-62). Then the same command once more, `2 passed` again.
Measure for the report: wall time of the test line in the output (Cypress baseline for FLEET-62: 56.6 s).
Rule: if a step fails, worker reports the failing step, the error and `test-results/*/error-context.md` page snapshot. Max 2 fix rounds, then STOP and report.

## Dispatch plan, Phase 1

| Wave | Blueprints | Parallel |
|---|---|---|
| 1 | BP-00, BP-02, BP-03 | yes, disjoint files |
| 2 | BP-01, then BP-01b | no (npm) |
| 3 | BP-05, BP-04 | yes after wave 2 |
| 4 | BP-06 | no |
| 5 | BP-07 | no, needs live Rancher |

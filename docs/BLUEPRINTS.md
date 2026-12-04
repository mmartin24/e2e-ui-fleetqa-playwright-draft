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

## Cypress to Playwright translation rules (added 2026-12-03 after slices 1 and 2; apply to every blueprint)

| Cypress | Playwright port |
|---|---|
| `cy.contains(text)` | `getByText(containsText(text))` (case-sensitive, whitespace-tolerant regex from `helpers/ui.ts`). Never `getByText('string')`: it is case-insensitive and matches hidden nodes. Add `.first()` plus a why-comment because Cypress takes the first match. |
| `cy.get(sel).contains(text)` | `page.locator(sel).getByText(containsText(text)).first()`: Cypress yields the deepest element holding the text, not the container. |
| `.type(text)` | `pressSequentially(text, { delay })` inside `expect(async () => {...}).toPass()` with an assertion on the typed value. `fill()` is dropped by Rancher inputs that re-render. |
| `.attr()` / `.val()` (jQuery) | reads the first matched element: `.first()` plus comment. `.text()` joins all matched elements. |
| `.should('not.exist')` | `toHaveCount(0)`, not `not.toBeVisible()`. |
| `cy.wait(ms)` | no fixed sleep: replace with a condition (visible, detached, `toPass`). State which condition in a comment. |
| `$body.find(x).length` branching | explicit wait for one outcome, then branch on it. Never a bare catch: catch only `errors.TimeoutError`. |
| `click({ force: true })` | plain click first; `force` only with a comment saying why. |
| `data-testid` duplicates | `sortable-table-N-row` exists once per tab panel on detail pages. Scope the locator. |

## Review order (changed 2026-12-03)

Live run first (orchestrator, serial, one shared Rancher), then the two reviewers. Reviews before a live run found none of the expensive bugs in slices 1 and 2.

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

## Phase 2, slice 2: FLEET-144, 145, 146, 148, 160, 168, 172

Same rules as slice 1. Cypress sources (read-only): `/home/mmartin/work/suse/repos/fleet-e2e/tests/cypress/support/commands.ts` and `.../e2e/unit_tests/p0_fleet.spec.ts`. Each Cypress `cy.wait(N)` becomes a web-first wait on the state it was waiting for, never `waitForTimeout`. Spec workers WRITE the spec and run only `npx tsc --noEmit`; the orchestrator runs live tests serially (one shared Rancher). Spec header and `beforeEach` as in `tests/p0/deploy-public.spec.ts` (`page.goto('/')`, `deleteAllFleetRepos(page)`), because the Cypress file has a top-level `beforeEach` that does the same. Tags go in the test title (`@p0 @fleet-NNN`) and `{ tag: [...] }`, as in the existing spec. Reviewer scope: `docs/` is orchestrator-owned and out of scope.

### BP-14 nameSpaceMenuToggle in helpers/nav.ts
Status: OPEN
Files: `helpers/nav.ts` (edit, add only)
Port of `nameSpaceMenuToggle(namespaceName)` (commands.ts ~line 622): expect `.top > .ns-filter` visible; click it; scroll the `div.ns-item` containing the name into view and click it (`.first()` with comment); click `div.ns-dropdown.ns-open > i.icon.icon-chevron-up` (Cypress used `force: true`; plain click first, force only if the live run proves it needed, with a comment). Signature `nameSpaceMenuToggle(page, namespaceName: string)`.
Accept: `npx tsc --noEmit`

### BP-15 open3dotsMenu in helpers/table.ts
Status: OPEN
Files: `helpers/table.ts` (edit, add only)
Port of `open3dotsMenu(name, selection, checkNotInMenu = false)` (commands.ts ~line 506-570), signature `open3dotsMenu(page, name, selection?, checkNotInMenu = false)`.
- Row: `tr.main-row` containing `name` (`.first()` with comment), expect attached; click `.icon.icon-actions` inside it (Cypress `force: true`: plain click first; keep force only with a comment if a live run proves it needed).
- `checkNotInMenu`: read the menu items `.list-unstyled.menu > li, [role="menuitem"]`, expect none has text equal to `selection`; then close the menu (click `body` at position 0,0).
- else if `selection`: option locator `.list-unstyled.menu > li > span, div.dropdownTarget` filtered by text containing `selection`, `.first()` with comment; expect visible; click.
- If `selection === 'Force Update'`: port the pop-up branch: if `.card-title > h4` contains text `Force Update`, button `[data-testid="deactivate-driver-confirm"] > span` must be visible and contain `Update`; click it. Then Cypress repeats the click when the object was modified: wait until the button is gone or its text is exactly `Update`; if still present with text `Update`, click again (use `expect.poll`/`toPass`, 30 s). No sleeps.
- Finally expect the text `Edit Config` to have count 0 (Cypress: `contains('Edit Config').should('not.exist')`), only in the `else if (selection)` branch, as in the source.
Accept: `npx tsc --noEmit`

### BP-16 verifyJobDeleted in helpers/fleet.ts
Status: OPEN (imports `nameSpaceMenuToggle` from `./nav`, `filterInSearchBox` from `./table`; BP-14 lands in parallel, signatures are fixed above)
Files: `helpers/fleet.ts` (edit, add only)
Port of `verifyJobDeleted(repoName, verifyJobDeletedEvent = true)` (commands.ts ~line 1346): if the flag: click `Recent Events` inside `ul[role="tablist"]`; in `section#events table, section[data-testid="tab-panel-events"] table` expect text `job deletion triggered because job succeeded` visible within 20 s (`.first()` with comment). Then `accesMenuSelection(page,'local','Workloads','Jobs')`, `nameSpaceMenuToggle(page,'All Namespaces')`, `filterInSearchBox(page, repoName)`, expect text `There are no rows which match your search query.` visible inside `table > tbody > tr`.
Accept: `npx tsc --noEmit`

### BP-17 tests/p0/gitjob-security.spec.ts (FLEET-160)
Status: OPEN (after BP-14..16 not needed; uses existing helpers only)
Files: `tests/p0/gitjob-security.spec.ts` (new)
Port p0_fleet.spec.ts lines 779-833 ("Test GitJob security context", FLEET-160) 1:1, including both version branches: `rancherAtLeast(16)` for the Security Context entry (visible text click vs `section#container-0` `[data-testid="btn-securityContext"]`), and the `/\/2\.(1[4-9]|[2-9][0-9])/.test(rancherVersion())` branch for checkbox `aria-checked` vs `input[name=...]:checked` values. Steps: `accesMenuSelection(page,'local','Workloads','Pods')`, `filterInSearchBox(page,'gitjob')`, `verifyTableRow(page,0,'Running','gitjob')`, click `td.col-link-detail a` filtered by `gitjob` (`.first()`), `clickButton(page,'Config')`, then the checks, finally the Drop Capabilities check (`[data-testid="input-security-drop"] .labeled-select .v-select span.vs__selected` containing `ALL`, visible).
Accept: `npx tsc --noEmit`

### BP-18 tests/p0/known-hosts-default.spec.ts (FLEET-168)
Status: OPEN (after BP-14, BP-15)
Files: `tests/p0/known-hosts-default.spec.ts` (new)
Port of p0_fleet.spec.ts line 280 (FLEET-168), standalone: `accesMenuSelection(page,'local','Storage','ConfigMaps')`, `nameSpaceMenuToggle(page,'All Namespaces')`, `filterInSearchBox(page,'known-hosts')`, `open3dotsMenu(page,'known-hosts','Edit YAML')`, expect text `ssh-rsa` visible (`.first()` with comment). Do NOT port the sibling known-hosts tests or the `before` hook that rewrites the configmap.
Accept: `npx tsc --noEmit`

### BP-19 tests/p0/cabundle-secrets.spec.ts (FLEET-144)
Status: OPEN (after BP-14)
Files: `tests/p0/cabundle-secrets.spec.ts` (new)
Port p0_fleet.spec.ts lines 463-482 (FLEET-144). repoName `local-144-test-cabundle-secrets-not-created`, repoUrl `https://github.com/rancher/fleet-examples`, branch `master`, path `simple`, `local: true`. Steps: addFleetGitRepo; clickButton `Create`; verifyTableRow(0,'Active','1/1'); accesMenuSelection('local','Storage','Secrets'); nameSpaceMenuToggle('All Namespaces'); filterInSearchBox(repoName+'-cabundle'); expect text `There are no rows which match your search query.` visible. FLEET-142 is NOT in this file (needs TLS wizard options and the known_hosts fixture, separate blueprint later).
Accept: `npx tsc --noEmit`

### BP-20 tests/p0/job-cleanup.spec.ts (FLEET-145, 146, 148)
Status: OPEN (after BP-14..16)
Files: `tests/p0/job-cleanup.spec.ts` (new)
Port p0_fleet.spec.ts lines 681-777 for 145, 146 and 148 (skip 147: `cy.exec` and a GitHub token). Shared consts `repoUrl='https://github.com/rancher/fleet-test-data/'`, `branch='master'`, `path='qa-test-apps/nginx-app'`.
- 145: addFleetGitRepo local, Create, verifyTableRow(0,'Active','1/1'), checkGitRepoStatus(repoName,'1 / 1','1 / 1'), verifyJobDeleted(repoName).
- 146: same start, then `open3dotsMenu(page, repoName, 'Force Update')`, verifyTableRow(0,'Active','1/1'), replace the 2 s sleep by waiting for the table row to still show Active (verifyTableRow already polls); checkGitRepoStatus; verifyJobDeleted.
- 148: path `qa-test-apps/nginx-app-bad-path`; addFleetGitRepo local, Create; verifyTableRow(0, /Git Updating|Error/, '0/0'); click the repo name link (`td.col-link-detail a` filtered by repoName, `.first()`); click `Recent Events` in `ul[role="tablist"]`; expect the events rows `section#events table tbody tr, section[data-testid="tab-panel-events"] table tbody tr` to have count 2; expect text `GotNewCommit` and `GitJob was created` visible (20 s); expect text `job deletion triggered because job succeeded` count 0; then accesMenuSelection('local','Workloads','Jobs'), nameSpaceMenuToggle('All Namespaces'), filterInSearchBox(repoName), expect repoName visible in `table > tbody > tr`.
Accept: `npx tsc --noEmit`

### BP-21 tests/p0/lifecycle-secrets.spec.ts (FLEET-172)
Status: OPEN (after BP-14, BP-15)
Files: `tests/p0/lifecycle-secrets.spec.ts` (new)
Port p0_fleet.spec.ts lines 885-912 (FLEET-172). repoName `simple-chart-secret`, repoUrl `https://github.com/rancher/fleet-test-data/`, branch `master`, path `simple-chart`, `local: true`. Steps as Cypress: addFleetGitRepo, Create, verifyTableRow(0,'Active','1/1'), accesMenuSelection('local','Storage','Secrets'), nameSpaceMenuToggle('All Namespaces'), filterInSearchBox(repoName), open3dotsMenu('fleet.cattle.io/bundle-deployment/v1alpha1','Edit YAML'), expect text `stagedValues: eyJuYW1lIjoiZXhhbXBsZS12YWx1ZSJ9` and `values: eyJuYW1lIjoiZXhhbXBsZS12YWx1ZSJ9` visible (`.first()` with comment), clickButton('Cancel'), filterInSearchBox(repoName), open3dotsMenu('fleet.cattle.io/bundle-values/v1alpha1','Edit YAML'), expect `values.yaml: eyJuYW1lIjoiZXhhbXBsZS12YWx1ZSJ9` visible, clickButton('Cancel').
Accept: `npx tsc --noEmit`


## Phase 2, slice 3: FLEET-142, FLEET-150 (2026-12-03)

Owner decision 2026-12-03: `deleteAllFleetRepos` stays exactly as in Cypress (wipes all repos in `fleet-local` and `fleet-default`). No per-repo delete helper. Specs keep calling `deleteAllFleetRepos` in `beforeEach`.

FLEET-142 deviation: the Cypress `before` hook rewrites the `known-hosts` configmap from a `known_hosts` fixture, to restore values changed by unported known-hosts tests. The port changes no known-hosts data, so the hook and fixture are omitted. Note in the spec header.

### BP-23 tlsOption and tlsCertificate in addFleetGitRepo
Status: OPEN
Files: `helpers/fleet.ts`, `fixtures/cabundle-file.pem` (copy of `/home/mmartin/work/suse/repos/fleet-e2e/tests/cypress/assets/cabundle-file.pem`; source read-only)
Add `tlsOption?: string` and `tlsCertificate?: string` (path relative to repo root) to `AddFleetGitRepoOpts`. Read commands.ts lines 215-300 first for the order. Port lines 283-298, placed after the `Next` that leaves the repo form (where Cypress puts it, after the auth step) and before the final `Next`: click `getByText(containsText('TLS Certificate Verification'))` (`.first()` plus why-comment); click option `ul.vs__dropdown-menu > li > div` filtered by case-insensitive regex of `escapeRegExp(tlsOption)` (Cypress `matchCase: false`), wait visible 15 s, click. Then always type the certificate (Cypress `if ((tlsOption = ...))` is an assignment, always true): read with `fs.readFileSync(path.resolve(tlsCertificate), 'utf8')`, fill `textarea[placeholder="Paste in one or more certificates, starting with -----BEGIN CERTIFICATE----"]`, assert `toHaveValue`; if the value is dropped use the `toPass` retry. Remove `tls` from the TODO comment.
Accept: `npx tsc --noEmit`

### BP-24 tests/p0/cabundle-create.spec.ts (FLEET-142)
Status: OPEN (after BP-23)
Files: `tests/p0/cabundle-create.spec.ts` (new)
Port p0_fleet.spec.ts lines 438-460 without the `before` hook (deviation note in header). repoName `local-142-test-bundle-secrets`, repoUrl `https://github.com/rancher/fleet-examples`, branch `master`, path `simple`, tlsOption `Specify additional certificates to be accepted`, tlsCertificate `fixtures/cabundle-file.pem`, `local: true`. Steps: addFleetGitRepo, `Create`, verifyTableRow(0,'Active','1/1'), accesMenuSelection('local','Storage','Secrets'), nameSpaceMenuToggle('All Namespaces'), filterInSearchBox(repoName+'-cabundle'), verifyTableRow(0,'Active',repoName+'-cabundle'), deleteAllFleetRepos, accesMenuSelection('local','Storage','Secrets'), `expect(page.locator('tr.main-row').filter({ hasText: containsText('-cabundle') })).toHaveCount(0)`. `beforeEach`: goto('/'), deleteAllFleetRepos. Tags as in the other specs.
Accept: `npx tsc --noEmit`

### BP-25 helpers/yaml.ts
Status: OPEN
Files: `helpers/yaml.ts` (new)
Port commands.ts lines 1297-1345: `getYamlEditorValue(page): Promise<string>`, `scrollYamlEditorTo(page, text)`, `setYamlEditorValue(page, value)`. `page.evaluate` on first `.CodeMirror, .cm-editor` (`.first()` plus comment). CodeMirror 5: `el.CodeMirror.getValue()`. CodeMirror 6: `el.querySelector('.cm-content')`, view = `content.cmTile?.root?.view || content.cmView?.rootView?.view`, `view.state.doc.toString()`. scroll: `pos = doc.toString().indexOf(text)`, `view.dispatch({ effects: view.constructor.scrollIntoView(Math.max(pos, 0), { y: 'center' }) })`. set: dispatch `changes: { from: 0, to: view.state.doc.length, insert: value }`. No `any`: use local interfaces for the host element and the minimal view type. Wait for the editor first (`.first().waitFor()`).
Accept: `npx tsc --noEmit`; `grep -nE ": any|as any" helpers/yaml.ts; echo grep=$?` -> `grep=1`

### BP-26 tests/p0/gitjob-toleration.spec.ts (FLEET-150)
Status: OPEN (after BP-25)
Files: `tests/p0/gitjob-toleration.spec.ts` (new)
Port p0_fleet.spec.ts lines 835-884. repoName `local-150-gitjob-cloudprovider-toleration`, repoUrl `https://github.com/rancher/fleet-test-data/`, branch `master`, path `qa-test-apps/nginx-app-bad-path`, toleration `node.cloudprovider.kubernetes.io/uninitialized`. Steps: addFleetGitRepo local, Create, verifyTableRow(0,/Git Updating|Error/,'0/0'), accesMenuSelection('local','Workloads','Jobs'), nameSpaceMenuToggle('All Namespaces'), filterInSearchBox(repoName), verifyTableRow(0,/Active|Running|Failed|Error/,repoName). Branch on `/\/2\.11/.test(rancherVersion())`: 2.11 = row `.icon.icon-actions` click, then menu item matching `/View YAML|Edit YAML/` (`.first()` plus comment); else click `td.col-link-detail a` filtered by containsText(repoName) (`.first()`), `clickButton('Show Configuration')`, click `[data-testid="btn-yaml-tab"]` filtered by containsText('YAML'). Then `getYamlEditorValue`: `expect(yaml.includes(toleration), msg).toBe(true)` and `expect(yaml.includes('NoSchedule'), msg).toBe(true)` with the Cypress messages; `scrollYamlEditorTo`; `scrollIntoViewIfNeeded` then `expect(page.locator('.CodeMirror, .cm-editor').getByText(containsText(toleration)).first()).toBeVisible()`. `beforeEach`: goto('/'), deleteAllFleetRepos. No afterEach (parity).
Accept: `npx tsc --noEmit`

## Phase 3: owner layout changes (2026-12-04)

Owner order 2026-12-04 after a headed run: (1) mirror the Cypress layout, one spec file per Cypress spec file; (2) the login must not show up as a second test.

### BP-27 merge tests/p0/*.spec.ts into tests/p0_fleet.spec.ts
Status: OPEN
Files: `tests/p0_fleet.spec.ts` (new), delete the 8 files `tests/p0/{cabundle-create,cabundle-secrets,deploy-public,gitjob-security,gitjob-toleration,job-cleanup,known-hosts-default,lifecycle-secrets}.spec.ts` and the then-empty `tests/p0/` directory (use `rm`, nothing else), `package.json` (script `test:p0` becomes `playwright test tests/p0_fleet.spec.ts`)
Read all 8 files first. Build one file: header comment (what it ports: Cypress `p0_fleet.spec.ts`, FLEET ids covered, deviations from the per-file headers: 142 without the `before` hook, 147 dropped), one merged import block (de-duplicated, paths `../helpers/...` instead of `../../helpers/...`), then every `test.describe` block copied unchanged in this order: FLEET-62, 142, 144, 145/146/148, 150, 160, 168, 172. Keep every test body, `beforeEach`, title, tag, helper constant and comment exactly as is. Module-level constants with the same name in two files: rename with a FLEET-id suffix and update uses. Do not refactor, do not change any behavior.
Accept: `npx tsc --noEmit`; `npx playwright test tests/p0_fleet.spec.ts --list` prints 10 tests (plus the login project line if it still exists); `grep -nE "waitForTimeout|test\.only|page\.pause|: any|as any" tests/p0_fleet.spec.ts; echo grep=$?` -> `grep=1`; `ls tests/p0 2>&1` -> no such directory.

### BP-28 login via globalSetup instead of a setup project
Status: OPEN
Files: `global-setup.ts` (new, repo root), `playwright.config.ts`, delete `tests/auth.setup.ts` (use `rm`)
Move the logic of `tests/auth.setup.ts` unchanged (first-login branch, normal-login branch, welcome banner check, `closeWelcomeModalIfPresent`, `storageState` save to `playwright/.auth/rancher.json`) into `global-setup.ts` exporting `export default async function globalSetup(): Promise<void>`. There is no `page` fixture in globalSetup: use `import { chromium, expect } from '@playwright/test'`, `const browser = await chromium.launch()`, `const context = await browser.newContext({ baseURL: requireEnv('RANCHER_URL'), ignoreHTTPSErrors: true, viewport: { width: 1596, height: 954 } })`, `const page = await context.newPage()`, and close the browser in a `finally`. `dotenv/config` is already loaded by the config. `expect` timeouts: use `{ timeout: 30_000 }` on the first visibility wait since the config default does not apply. In `playwright.config.ts`: add `globalSetup: './global-setup.ts'`, remove the `setup` project, `dependencies: ['setup']` and the `testIgnore` line. Keep the `chromium` project and its `storageState`. Keep `setup`-free imports of `../helpers/env` and `../helpers/ui` adjusted to `./helpers/...`.
Accept: `npx tsc --noEmit`; `grep -n "setup\|dependencies\|testIgnore" playwright.config.ts` shows only `globalSetup`; `ls tests/auth.setup.ts 2>&1` -> no such file. Worker does NOT run a live login (orchestrator does).

### BP-29 ESLint with no-floating-promises
Status: OPEN
Owner approval 2026-12-04 for exactly this inventory: devDependencies `eslint`, `typescript-eslint`; script `lint` in `package.json`; new file `eslint.config.mjs`; resulting `node_modules` and `package-lock.json` changes. Nothing else may be installed or added.
Files: `package.json`, `package-lock.json`, `eslint.config.mjs` (new)
Steps: `npm install --save-dev eslint typescript-eslint`. Create `eslint.config.mjs` (flat config) using `typescript-eslint` with `parserOptions: { projectService: true }`, files `**/*.ts`, ignores `node_modules`, `reports`, `test-results`, `playwright`, and the single rule set: `@typescript-eslint/no-floating-promises: 'error'` and `@typescript-eslint/await-thenable: 'error'`. No other rules. Add script `"lint": "eslint ."`.
Accept: `npx eslint .; echo exit=$?`. Report every finding verbatim. Do NOT fix findings in specs or helpers; report them. `npx tsc --noEmit` stays clean.

### BP-30 root-cause fix for dropped keystrokes (Add Path, table filter)
Status: OPEN
Evidence (orchestrator probes 2026-12-04, live): after `Add Path` the Rancher form re-renders the whole form about 90 ms after the click (DOM mutations at 36-38 ms and at 89 ms) and resets the new input to the model value (empty). Anything typed before the second render is wiped, so only the last keys survive ("imple"). After the DOM has been quiet for 200 ms, typing is stable (8 of 8 runs). The same race explains the FLEET-142 failure where text went into the open namespace dropdown instead of the table filter.
Files: `helpers/ui.ts`, `helpers/fleet.ts`, `helpers/nav.ts`, `helpers/table.ts`
1. `helpers/ui.ts`: add `export async function waitForDomQuiet(page: Page, quietMs = 200, maxMs = 5_000): Promise<void>`. It runs `page.evaluate` that installs a `MutationObserver` on `document.body` (`subtree`, `childList`, `attributes`, `characterData`), restarts a `quietMs` timer on every mutation and resolves when the timer fires, or when `maxMs` has passed since the call. The observer is disconnected before resolving. Comment: why it exists (Rancher re-renders forms and resets inputs to the model value; typing during the re-render is lost).
2. `helpers/fleet.ts` `addPathOnGitRepoCreate`: after `clickButton(page, 'Add Path')` wait for the input to be visible, call `waitForDomQuiet(page)`, then `await input.pressSequentially(path, { delay: 50 })` once and `await expect(input).toHaveValue(path)`. Remove the `toPass` retry loop and the `fill('')`.
3. `helpers/nav.ts` `nameSpaceMenuToggle`: after the chevron click that closes the dropdown, `await expect(page.locator('div.ns-dropdown.ns-open')).toHaveCount(0)`, then `await waitForDomQuiet(page)`. Keep everything else.
4. `helpers/table.ts` `filterInSearchBox`: call `waitForDomQuiet(page)` before the first click on the box. Replace the `toPass` loop with one pass: click, select all, delete, assert empty, `pressSequentially(filterText, { delay: 30 })`, assert contains / value. Keep the existing blur at the end. No retry.
Accept: `npx tsc --noEmit`; `grep -nE "waitForTimeout|: any|as any" helpers/*.ts; echo grep=$?` -> `grep=1`. Worker runs no live tests.

### BP-31 one support file: helpers/*.ts merged into support/commands.ts
Status: OPEN
Owner order 2026-12-04: no helper folder with many files; one single file like Cypress `support/commands.ts`.
Files: `support/commands.ts` (new), delete `helpers/env.ts`, `helpers/ui.ts`, `helpers/nav.ts`, `helpers/table.ts`, `helpers/fleet.ts`, `helpers/yaml.ts` and the empty `helpers/` directory (use `rm`/`rmdir`, nothing else), edit `tests/p0_fleet.spec.ts` and `global-setup.ts` (imports only).
Steps: read all 6 helper files first. Create `support/commands.ts`: one header comment, ONE import block (`@playwright/test`, `node:fs`, `node:path` as used), then sections in this order with a `// ===== <name> =====` banner each: env, ui, nav, table, yaml, fleet. Copy every function, constant and interface unchanged (same names, same exports, same comments, same behavior). Remove the internal cross-file imports (`./env`, `./ui`, ...). Fix `__dirname` based paths: the cert path in `addFleetGitRepo` is resolved with `nodePath.resolve(__dirname, '..', tlsCertificate)`; `support/` is one level below the repo root like `helpers/` was, so it stays valid. If two files declare the same module-level name, STOP and report. Do not refactor, rename, or reorder logic.
In `tests/p0_fleet.spec.ts` replace the 6 helper imports by one `import { ... } from '../support/commands';` with the same names (de-duplicated, alphabetical). In `global-setup.ts` replace both helper imports by one `import { closeWelcomeModalIfPresent, requireEnv } from './support/commands';`.
Accept: `npx tsc --noEmit`; `ls helpers 2>&1` -> no such directory; `grep -rn "helpers/" tests global-setup.ts playwright.config.ts; echo grep=$?` -> `grep=1`; `grep -nE "waitForTimeout|test\.only|page\.pause|: any|as any" support/commands.ts; echo grep=$?` -> `grep=1`; `npx playwright test tests/p0_fleet.spec.ts --list` prints 10 tests. Worker runs no live tests.

## Phase 4: remaining p0 tests (2026-12-04)

Owner order 2026-12-04: port all p0, then p1, then the rest. All shared code stays in the single file `support/commands.ts` (no new helper files). Secrets come from the shell environment (the owner's `~/.secrets/export-git-keys.sh` is sourced by the orchestrator in the same shell as the run; never print, log, or write secret values anywhere).

### BP-32 support/commands.ts: git auth options and checkApplicationStatus
Status: OPEN
Files: `support/commands.ts`
1. Read Cypress `gitRepoAuth` (support/commands.ts lines 57-85), the auth part of `addFleetGitRepo` (lines 195-300) and `checkApplicationStatus` (lines 895-920) in `/home/mmartin/work/suse/repos/fleet-e2e/tests/cypress/support/commands.ts` (read-only).
2. Add `export async function gitRepoAuth(page, gitOrHelmAuth = 'Git', gitAuthType?, userOrPublicKey?, pwdOrPrivateKey?, helmRepoURLRegex?)` in the fleet section. Click `getByText(containsText(`${gitOrHelmAuth} Authentication`))` (`.first()` plus why-comment), choose the entry in `ul.vs__dropdown-menu > li > div` matching `gitAuthType` case-insensitively (same pattern as the existing TLS dropdown code), then: `http` -> `typeValue(page, 'Username', user)` only if user is truthy, `typeValue(page, 'Password', pwd)`; `ssh` -> the two `textarea.no-resize.no-ease` (index 0 public key, index 1 private key): `expect(async () => { await ta.fill(value); await expect(ta).toHaveValue(value); }).toPass({ timeout: 15_000 })` for each; any other value -> click the visible text `gitAuthType` (`getByText(containsText(...))`, `.first()` plus comment). `helmRepoURLRegex` -> `typeValue(page, 'Helm Repos', regex)` before the type branches.
3. Extend `AddFleetGitRepoOpts` with `gitOrHelmAuth?`, `gitAuthType?`, `userOrPublicKey?`, `pwdOrPrivateKey?`, `helmRepoURLRegex?`. In `addFleetGitRepo`, after the second `Next` and BEFORE the TLS block, call `gitRepoAuth` when `gitAuthType` is set (same order as Cypress).
4. Add `export async function checkApplicationStatus(page, appName, clusterName = 'local', appNamespace = 'Only User Namespaces', present = true, firstNav = 'Workloads', resourceToCheck = 'Pods')`: `accesMenuSelection(page, clusterName, firstNav, resourceToCheck)`, `nameSpaceMenuToggle(page, appNamespace)`, `filterInSearchBox(page, appName)`; present -> `await expect(page.locator('table > tbody > tr.main-row[data-testid="sortable-table-0-row"]')).toContainText(appName, { timeout: 60_000 })`; not present -> the text of `td > span, td.text-center > span` (first match, comment why) must be one of `noRowsMessages` via `expect.poll` or `toPass`.
Accept: `npx tsc --noEmit`; `grep -nE "waitForTimeout|test\.only|page\.pause|: any|as any" support/commands.ts; echo grep=$?` -> `grep=1`. No live runs.

### BP-33 tests/p0_fleet.spec.ts: private repos over HTTP and SSH (FLEET-6, 7, 98, 191, 2, 3, 4)
Status: OPEN (after BP-32)
Files: `tests/p0_fleet.spec.ts` (append blocks after the FLEET-62 block; keep every existing block unchanged; extend the one import line from `../support/commands`)
Port `p0_fleet.spec.ts` lines 18-22 constants (`appName = 'nginx-keep'`, `clusterName = 'imported-0'`, `branch = 'main'`, `path = 'nginx'`; rename to avoid clashing with existing constants, e.g. `appNameNginx`) and the two describe blocks at lines 51-170 of the Cypress spec (HTTP: ids 6 GitLab, 7 Gh, 98 Azure, plus 191 skipped when `/\/2\.11/.test(rancherVersion())`; SSH: ids 2 GitLab, 3 Bitbucket, 4 Github).
Credentials: read from `process.env` only. HTTP: user `process.env[`${provider.toUpperCase()}_PRIVATE_USER`]` and pwd `..._PRIVATE_PWD` (provider 'Gh' -> `GH_PRIVATE_USER`; GitLab has no user, as in Cypress where the value is undefined). SSH: `RSA_PUBLIC_KEY_QA` and `RSA_PRIVATE_KEY_QA`. 191 uses only `GH_PRIVATE_PWD`. Do not print these values; use no `console.log`, no `test.info().annotations` with them. If a needed variable is unset, `test.skip(!value, 'missing <VAR NAME>')` (names only).
Bodies as in Cypress: `fleetNamespaceToggle(page, 'fleet-default')`, `addFleetGitRepo(...)` with `gitAuthType`, user/pwd, no `local`; `clickButton(page, 'Create')`; HTTP: `checkGitRepoStatus(page, repoName, '1 / 1')` then `checkApplicationStatus(page, appNameNginx, clusterNameDs)`; SSH: `verifyTableRow(page, 0, 'Active')`, then `await expect(page.getByText(containsText('0/0'))).toHaveCount(0, { timeout: 20_000 })` (Cypress: `contains('0/0').should('not.exist')`), then `checkGitRepoStatus`, `checkApplicationStatus`; end with `deleteAllFleetRepos(page)`. 191: `local: true`, no namespace toggle, `checkGitRepoStatus(page, repoName, '1 / 1')`, `deleteAllFleetRepos`. Keep titles `FLEET-N: ... @p0 @fleet-N` and tags like the existing tests. Retries stay in the global config.
Accept: `npx tsc --noEmit`; `npx playwright test tests/p0_fleet.spec.ts --list` prints 17 tests; banned grep clean. No live runs.

### BP-34 test.fixme for FLEET-6, 98, 3
Status: OPEN
Files: `tests/p0_fleet.spec.ts`
Owner order 2026-12-04: park FLEET-6, 98 and 3 with `test.fixme` and the reason. Do not change bodies or tags. Inside the HTTP loop and the SSH loop, call `test.fixme(condition, reason)` as the first statement of the test body (before the `test.skip` lines), where condition is `qase_id === N`:
- 6: `GitLab rejects the HTTP credential (HTTP Basic: Access denied); same result in Cypress on 2026-12-04. Refresh the GitLab token.`
- 98: `Azure PAT expired ("The Personal Access Token used has expired"). Refresh AZURE_PRIVATE_PWD.`
- 3: `Bitbucket moved its SSH host; bitbucket.org no longer accepts SSH. Use git@ssh.bitbucket.org URL (check repo path).`
Use one lookup object per describe block, e.g. `const fixmeReasons: Record<number, string> = {...}` and `test.fixme(qase_id in fixmeReasons, fixmeReasons[qase_id] ?? '')`. Accept: `npx tsc --noEmit`; `npx eslint .`; banned grep clean; `npx playwright test tests/p0_fleet.spec.ts --list` prints 17 tests. No live runs.

# Fleet E2E: Cypress → Playwright POC — Harness and Execution Plan

Date: 2026-11-26
Owner of commits: user (agent never commits or pushes)
Status: awaiting approval, not executed

## 1. Goal

Decide whether moving `repos/fleet-e2e/tests/cypress` to Playwright is worth it.
Proof = 10 p0 tests converted, green, measured against Cypress on the same Rancher.

Out of scope for v0: cloud providers, AppCo, private SSH/GitHub webhook tests,
rbac, p1/p1_2, Qase upload, Kubernetes terminal helper.

## 2. Scope

Tests (10, all local cluster, no `cy.exec`, no kubectl):

| Qase | Test | Needs |
|---|---|---|
| 62 | deploy app from public repo to local cluster | local |
| 142 | cabundle secret created | local |
| 144 | cabundle secret not created without cert | local |
| 145 | gitjob cleanup | local |
| 146 | gitjob cleanup on force update | local |
| 148 | gitjob unsuccessful job is not deleted (replaces 147) | local |
| 150 | gitjob tolerates cloudprovider taint | local |
| 160 | gitjob pod security context | local |
| 168 | default known-host configmap (ported standalone: the cypress describe `before` hook needs cy.exec, canvas terminal and RSA keys, all dropped) | local |
| 172 | gitjob stores helm values in secret | local |

Helpers required (27): login, burgerMenuToggle, accesMenu, clickButton,
clickNavMenu, typeValue, byLabel, getBySel, verifyTableRow, filterInSearchBox,
open3dotsMenu, nameSpaceMenuToggle, fleetNamespaceToggle, accesMenuSelection,
continuousDeliveryMenuSelection, addFleetGitRepo, checkGitRepoStatus,
checkApplicationStatus, deleteAllFleetRepos, verifyJobDeleted, addYamlFile,
getYamlEditorValue, scrollYamlEditorTo, clickCreateGitRepo, deleteAll,
gitRepoAuth, setInputFiles (attachFile replacement).

## 3. Environment

Deployment uses the existing, approved my-scripts tooling. No new deploy script.

```
cd /home/mmartin/work/suse/my-scripts
./deploy.sh rancher-prime 2.16 0      # local cluster only; shortlist needs no downstreams
```

Retrieve URL and credentials from deploy output. Downstreams (`imported-0`) only
become necessary in later phases (p1/rbac), not in v0.

Pre-checks before deploying (never nuke a live environment blind):

```
docker ps --format '{{.Names}}\t{{.Image}}'
systemctl is-active k3s
```

Version proof for the report: Rancher `server-version` setting plus
`kubectl -n cattle-fleet-system get pods -o jsonpath=...` for Fleet images.

## 4. Roles

| Role | Model | Writes | Reads | Never |
|---|---|---|---|---|
| Orchestrator | deepseek-v4-flash (me) | blueprints, dispatch, gate decisions, process docs, retro | all | product code |
| Worker | qwen3.6 | code, config, scripts of its blueprint only | its blueprint + named files | other files, commits |
| Reviewer | deepseek-v4-flash, fresh session | verdict lines | blueprint + diff + run output | code |
| Logger | glm5.3-flash | docs/WORKLOG.md, docs/retro-P<N>.md | worker report, verdict | any other file |
| Owner | user | commits, pushes, retro decisions | all | — |

100 percent of written code is authored by qwen3.6. Reviewer and orchestrator
never modify code; they return findings and the worker applies them.

## 5. Loop (per work unit)

```
1.  Orchestrator writes blueprint BP-NN with acceptance command.
1a. Orchestrator size check: >1 file or >150 LOC or >1 acceptance command -> split.
2.  Orchestrator dispatches: prompt contains only the blueprint.
3.  Worker implements, runs acceptance command, reports files changed and verbatim output.
4.  Reviewer compares diff against blueprint, returns PASS/FAIL per rule.
4a. On FAIL worker fixes only the listed deltas; back to step 4. Max 3 rounds, then blueprint is rewritten.
5.  Logger appends a WORKLOG.md row.
6.  Orchestrator gates: PASS plus expected output -> unit done.
7.  Owner commits when the phase closes.
```

Dispatch constraints: code-only units may run two workers in parallel on
disjoint files; anything that touches the live Rancher UI runs one worker at a
time because the environment is shared and stateful.

## 6. Blueprint format

```
BP-09  helpers/ui.ts
Goal:    replace ecp-qa cypress lib primitives
Files:   helpers/ui.ts (new, max 120 LOC)
Exports: getBySel(p, name), clickButton(p, label), typeValue(p, label, value),
         byLabel(p, label), clickNavMenu(p, path[])
Source:  tests/node_modules/@rancher-ecp-qa/cypress-library/index.ts (full read)
Locators: verified with playwright MCP, listed per function
Banned:  waitForTimeout, .first(), nth-child selectors
Accept:  npx playwright test tests/smoke/login.spec.ts --project=chromium
Expect:  1 passed
Report:  files changed, verbatim output, deviations
```

## 7. Review rubric

| Check | Fail |
|---|---|
| Diff inside blueprint file list | any extra file |
| Size | over budget by more than 20 percent |
| Signatures | name or parameters differ from blueprint |
| Locators | not the MCP-verified ones |
| Acceptance output | not verbatim, or missing "passed" |
| Banned patterns | waitForTimeout, .first(), test.only |
| Cypress parity | an assertion present in the cypress source is missing |

## 8. Harness architecture (what the worker builds)

| Layer | Files | Rule |
|---|---|---|
| Config | playwright.config.ts | workers 1, fullyParallel false, retries 1, timeout 300000, expect 10000, trace retain-on-failure, video retain-on-failure, screenshot only-on-failure, ignoreHTTPSErrors |
| Env | helpers/env.ts | only place reading process.env; fails fast on missing vars; exports rancherAtLeast(n) |
| Auth | tests/auth.setup.ts | one login per run, storageState at playwright/.auth/rancher.json |
| Fixtures | fixtures/test.ts | exports env, rancher, fleet, yamlEditor, capture; tests import only from here |
| Shell POM | pages/rancher-shell.ts | burger menu, nav, namespace selector, banner only |
| Actions | helpers/ui.ts, nav.ts, table.ts, menu.ts, fleet.ts, yaml-editor.ts | Rancher flows; locators MCP-verified |
| Reporting | reports/junit.xml, html report | trace and video for failures |

Conventions: prefer data-testid, then role, then text; no nth-child; no bare
.first(); describe-level tags `@p0`, `@pr-tests`, test-level `@fleet-<qase>`;
Qase ids kept as annotations; serial mode per spec; beforeEach and afterEach
call deleteAllRepos; no network downloads during a test; fixtures are committed
copies from fleet-e2e assets.

## 9. Blueprint index

| BP | Unit | Files | Acceptance |
|---|---|---|---|
| 01 | package.json, tsconfig.json | 2 | npm ci / tsc --noEmit |
| 02 | .gitignore, .env.example | 2 | file inspection |
| 03 | playwright.config.ts | 1 | npx playwright test --list |
| 04 | helpers/env.ts | 1 | tsc --noEmit |
| 05 | tests/auth.setup.ts | 1 | setup project green |
| 06 | tests/smoke/login.spec.ts | 1 | smoke green |
| 07 | scripts/start-playwright-tests | 1 | dry run prints docker line |
| 08 | opencode.json (MCP entry, project-local) | 1 | opencode mcp list shows playwright |
| 09 | helpers/ui.ts | 1 | smoke green |
| 10 | helpers/nav.ts | 1 | smoke nav green |
| 11 | pages/rancher-shell.ts | 1 | smoke green |
| 12 | fixtures/test.ts | 1 | tsc --noEmit |
| 13 | helpers/table.ts (verifyTableRow) | 1 | clusters row 0 Active |
| 14 | helpers/menu.ts (search, namespace, 3dots) | 1 | smoke green |
| 15 | helpers/fleet.ts (createGitRepo) | 1 | repo created |
| 16 | helpers/fleet.ts (status checks) | 1 | status 1/1 |
| 17 | helpers/fleet.ts (delete/cleanup) | 1 | empty table |
| 18 | helpers/yaml-editor.ts | 1 | read gitrepo yaml |
| 19 | tests/p0/public-repo.spec.ts (62) | 1 | green twice |
| 20 | tests/p0/cabundle.spec.ts (142) | 1 | green twice |
| 21 | tests/p0/cabundle.spec.ts (144) | 1 | green twice |
| 22 | tests/p0/known-host.spec.ts (168) | 1 | green twice |
| 23 | tests/p0/secrets.spec.ts (172) | 1 | green twice |
| 24 | tests/p0/job-cleanup.spec.ts (145) | 1 | green twice |
| 25 | tests/p0/job-cleanup.spec.ts (146) | 1 | green twice |
| 26 | tests/p0/job-cleanup.spec.ts (148, replaces 147 which needs cy.exec and a GitHub token) | 1 | green twice |
| 27 | tests/p0/gitjob.spec.ts (150) | 1 | green twice |
| 28 | tests/p0/gitjob.spec.ts (160) | 1 | green twice |
| 29 | docs/POC-REPORT.md | 1 | three timed runs recorded |

Process documents (orchestrator, not worker): docs/HARNESS.md, docs/CONTRACT.md,
docs/BLUEPRINTS.md.

## 10. Installation inventory (needs explicit approval)

| Added | Detail |
|---|---|
| package.json, package-lock.json | npm init |
| node_modules/ | gitignored |
| devDependencies | @playwright/test, dotenv, typescript, @types/node |
| browsers | chromium + ffmpeg in ~/.cache/ms-playwright, about 300 MB |
| system packages | none expected; `npx playwright install-deps` only if launch fails, requires sudo |

## 11. MCP entry (approved, project-local only)

File: `opencode.json` in the project root. No global config change.

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "servers": {
      "playwright": {
        "type": "local",
        "command": ["npx", "-y", "@playwright/mcp@latest",
          "--headless", "--isolated",
          "--viewport-size=1596,954",
          "--test-id-attribute=data-testid",
          "--ignore-https-errors",
          "--ignore-roots",
          "--output-dir=.mcp-out"],
        "cwd": ".",
        "timeout": { "startup": 60000 }
      }
    }
  }
}
```

Usage rules: MCP is for locator discovery and verification only, never a source
of test results; one session at a time; `--storage-state` is added once
`playwright/.auth/rancher.json` exists.

## 12. Commit ledger (owner runs every commit)

| C | Scope | Message |
|---|---|---|
| C0 | empty repo | chore: initialize repository |
| C1 | remote | (user creates private repo, pushes) |
| C2 | BP-01..08, docs | feat(playwright): add harness bootstrap |
| C3 | BP-09..12 | feat(playwright): add ui primitives and fixtures |
| C4 | BP-13..14 | feat(playwright): add table and menu helpers |
| C5 | BP-15..17 | feat(playwright): add fleet gitrepo helpers |
| C6 | BP-18 | feat(playwright): add yaml editor helpers |
| C7 | BP-19,20,21 | feat(e2e): convert public repo and cabundle tests |
| C8 | BP-22,23 | feat(e2e): convert known-host and secrets tests |
| C9 | BP-24,25,26 | feat(e2e): convert gitjob cleanup tests |
| C10 | BP-27,28 | feat(e2e): convert gitjob tolerance and security tests |
| C11 | BP-07 final, CI notes | ci(playwright): add pilot runner script |
| C12 | BP-29 | docs(playwright): add poc comparison report |

## 13. Evaluation and gates

Three consecutive runs of `npx playwright test tests/p0`, timed. Compared
against a Cypress run of the same 10 tests on the same environment (optional
baseline, needs user order to execute).

| Metric | GO | NO-GO |
|---|---|---|
| 10 of 10 green, three runs | yes | persistent failure |
| Flake rate | 10 percent or less | above 25 percent |
| Wall time per test | 1.5x cypress or less | above 3x |
| Conversion effort | 45 min per test or less | above 2 h per test |
| Trace usable on every failure | yes | no |

## 14. Retrospective (phase close)

Filled from WORKLOG.md only, maximum 10 lines: units done versus planned,
rework rate, worst unit and cause, blueprint rewrites, wall time, paid tokens,
one decision per weak unit. Written by orchestrator, decided with the owner,
saved as docs/retro-P<N>.md.

## 14b. Amendments (2026-12-03, owner approved "go ahead")

- Orchestrator is Sonnet 5.5 (paid), not deepseek. Worker is `helmcode/qwen3.6` for 100 percent of code, config, scripts and docs. Code reviewers are `helmcode/glm5.3-flash` and `helmcode/deepseek-v4-flash` (two independent reviews per unit, owner order 2026-12-03). Orchestrator only writes blueprints and gates.
- Shortlist: 62, 142, 144, 145, 146, 148, 150, 160, 168 (standalone), 172. FLEET-147 dropped (cy.exec + GitHub token).
- FLEET-142 needs the `known_hosts` fixture and an existing `known-hosts` configmap (its cypress `before` hook).
- Order is vertical: bootstrap, then FLEET-62 end to end with only the helpers it needs, measure, then the rest. Fixtures and POM only after 3 green tests.
- Mechanical gates before LLM review: `tsc --noEmit`, banned-pattern grep, assertion count against the cypress source.
- LOC cap is a soft target. Hard cap: 1 file and 1 acceptance command per blueprint.
- Cypress baseline run on the same Rancher is mandatory for the verdict (needs owner order to execute).
- `deploy.sh rancher-prime 2.16 0` is unverified (N=0 untested). Fall back to N=1.
- Orchestrator state lives in docs/BLUEPRINTS.md and docs/WORKLOG.md; new orchestrator session per phase.

## 15. Open approvals

1. Installation inventory in section 10.
2. `git init` in the project directory.
3. Phase 1 start (writes begin).

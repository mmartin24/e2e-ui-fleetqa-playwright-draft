# e2e-ui-fleetqa-playwright

Playwright port of the Fleet UI e2e suite (Cypress, `rancher/fleet-e2e`), built by a human owner with a harness of AI agents that each have one job.

Status: proof of concept. 17 tests of `p0_fleet.spec.ts` are ported. Tests that need further attention are marked with `test.fixme`.

## Why

Two questions:

1. Can the Fleet UI e2e suite move from Cypress to Playwright?
2. Can cheaper models write most of the code if a stronger model controls the work?

Answers so far:

- The original 10 tests run 10 of 10 green with retries off, in about 3.5 minutes.
- On the 3 tests with a Cypress baseline, Playwright was 17 to 42 percent faster (single runs, indicative only).
- Every failure comes with a trace, a screenshot, a video and the failing locator with its call log. Root causes took minutes.
- Cheaper models wrote all the code. Only the harness below made that safe.

## The harness

One stronger model controls the work. Cheaper models do the typing and the reviewing. The owner decides and commits.

| Role | Who | Does |
|---|---|---|
| Owner | QA engineer | Sets scope, approves installs, watches headed runs, commits. |
| Orchestrator | Claude Sonnet 5.5 | Writes blueprints, runs every live test, diagnoses failures from evidence, keeps the log. Writes no product code. |
| Worker | `qwen3.6` | Writes all code, config and scripts. Never runs live tests, never writes to git. |
| Reviewers | `glm5.3-flash`, `deepseek-v4-flash` | Read-only and independent. One finding per line. |

Loop, per work unit:

1. Orchestrator reads the Cypress source and writes a blueprint: files to touch, numbered steps, one acceptance command.
2. Worker implements and returns a fixed-format report.
3. Mechanical gates: `tsc --noEmit`, a grep for banned patterns, ESLint `no-floating-promises`.
4. Orchestrator reads the diff against the Cypress source.
5. Live run by the orchestrator only, serial, on one shared Rancher.
6. Failures are diagnosed from the page snapshot, trace, `kubectl` and scratch probes. The worker's diagnosis is a claim and gets verified before a fix is dispatched.
7. Two reviewers, after the live run.
8. Entry in `docs/WORKLOG.md`, then a retro at the end of each batch.

Core rule: a worker's report is a claim, never proof. Only a live run proves anything.

## The retros

Every batch ends with a written retro in `docs/retro-P1.md`. It lists what went wrong, who caused it (worker or orchestrator) and which rule changes. Orchestrator mistakes are recorded the same way as worker mistakes.

Rules that came out of the retros:

| Finding | Rule |
|---|---|
| Reviews before live runs found none of the costly bugs | Live run first, then reviewers. |
| `cy.contains` and `getByText('string')` behave differently | A Cypress-to-Playwright translation table that every blueprint uses. |
| A worker ran `git stash` | Git write commands are banned by name in every worker prompt. |
| Workers misdiagnosed 3 of 4 early failures | A worker's diagnosis is verified against snapshot, `kubectl` or trace before any fix. |
| A retry loop hid a typing bug for two days | No retry around typing or clicking without a probe-proven cause. |
| A worker dropped a wizard click and reported "no deviations" | The orchestrator reads the whole diff of any edited shared function. |
| "Environment problem" was claimed without a control run | Status stays "unexplained" until a control run exists. |

Best example: a headed run showed `imple` instead of `simple` typed into a form field. A retry loop had hidden it. Probes showed Rancher re-renders the form about 90 ms after a click and resets the input. One small helper that waits for a quiet DOM fixed it, removed the retries and made each test about 10 seconds faster.

## Token usage

Token usage, measured with `opencode stats` (this project, three days). The gateway reports cost as $0.00, so no money figure exists. The last two columns are an approximation.

| Model | Role | Tokens | If Claude only (estimate, range) | Claude tokens saved (range) |
|---|---|---|---|---|
| Claude Sonnet 5.5 | Orchestrator | 50.7m | 50.7m | 0 |
| `qwen3.6` | Worker, all code | 21.7m | 21.7m to 78.7m | 21.7m to 78.7m |
| `glm5.3-flash` | Reviewer | 3.5m | 3.5m to 11.0m | 3.5m to 11.0m |
| `deepseek-v4-flash` | Reviewer | 3.2m | 3.2m to 9.3m | 3.2m to 9.3m |
| Total | | 79.1m | 79.1m to 149.7m | 28.4m to 99.0m (36 to 66 percent of the Claude-only total) |

The "If Claude only" columns are an approximation. The low end assumes Claude uses as many tokens as the cheaper model for the same work. The high end assumes it uses its own average per call (about 114k), because its calls carry a larger context. Tokens are not cost: most are cache reads, and the gateway reports $0.00.

## Documents

All in `docs/`:

| File | Content |
|---|---|
| `PLAN.md` | Goal, scope, roles, loop, GO and NO-GO thresholds. |
| `BLUEPRINTS.md` | Every blueprint, the worker rules and the translation table. |
| `WORKLOG.md` | What was dispatched, what the live run showed, what changed. |
| `POC-REPORT.md` | Gate runs, timings, scoring against the plan. |
| `retro-P1.md` | Retrospectives: what went wrong, whose fault, which rule changed. |

## Before you run it

> **Warning: these tests are destructive and need a specific environment. Read this first.**

- **Use a dedicated Rancher, never a shared or production one.** Each test starts by deleting every GitRepo in `fleet-local` and `fleet-default`, as the Cypress suite does. It also creates namespaces, secrets and GitRepos.
- **Rancher with Fleet and one downstream cluster named `imported-0`.** Tested on Rancher `v2.16.0-35d6792-head` with Fleet 0.17.0. Other versions are untested.
- **Admin login.** `RANCHER_URL`, `RANCHER_USER`, `RANCHER_PASSWORD` and `RANCHER_VERSION` go in `.env`.
- **Internet access from the Rancher cluster** to `github.com/rancher/fleet-examples` and `github.com/rancher/fleet-test-data`.
- **Private-repo tests need credentials you must provide yourself.** They use private repos in the `fleetqa` organizations on GitHub, GitLab, Azure and Bitbucket. You probably have no access to these. Without the environment variables the tests are skipped, and the skip message names the variable. To run them, point the repo URLs in `tests/p0_fleet.spec.ts` at your own private repos and export the credentials in your shell (never in a file in this repo).
- **Tests marked `test.fixme`** are known to fail and are skipped on purpose.
- **Playwright, not Cypress.** Nothing here runs the Cypress suite.
- Node.js and npm.

## Setup

```
npm ci
npx playwright install chromium
cp .env.example .env
```

`.env`:

| Variable | Meaning |
|---|---|
| `RANCHER_URL` | `https://<host>.nip.io` |
| `RANCHER_USER` / `RANCHER_PASSWORD` | Admin login. |
| `RANCHER_VERSION` | For example `head/2.16`. Gates version-specific steps. |

Private-repo tests read credentials from the shell environment, never from files in this repo: `GITLAB_PRIVATE_USER`, `GITLAB_PRIVATE_PWD`, `GH_PRIVATE_USER`, `GH_PRIVATE_PWD`, `AZURE_PRIVATE_USER`, `AZURE_PRIVATE_PWD`, `RSA_PUBLIC_KEY_QA`, `RSA_PRIVATE_KEY_QA`. If one is missing, the test is skipped and the skip message names the variable.

## Run

```
npm run test:p0                                          # the whole p0 file
npx playwright test -g "FLEET-62"                        # one test by id
npx playwright test -g "FLEET-62" --headed --retries=0   # watch it
npm run report                                           # HTML report
npm run typecheck
npm run lint
```

Config: `workers 1` (shared Rancher), `retries 1`. Trace, video and screenshot are kept on failure only, under `test-results/`.

# POC report: Cypress to Playwright (phase 1, 10 tests)

Date: 2026-12-04. Written by the orchestrator from the live gate runs. The owner decides GO or NO-GO.

## Environment proof

Captured 2026-12-04 08:32, before the report was written.

- Rancher: `v2.16.0-35d6792-head` (`kubectl get settings.management.cattle.io server-version -o jsonpath='{.value}'`).
- Fleet chart: `fleet-111.0.1+up0.17.0`, app version `0.17.0` (`helm -n cattle-fleet-system list`).
- Fleet pods, all containers: `fleet-controller` (3 containers), `gitjob`, `helmops`, every image `stgregistry.suse.com/rancher/fleet:v0.17.0`.
- One downstream cluster. Rancher is shared, not dedicated.

## Gate runs

Command, run three times back to back from the project directory:

```
npx playwright test tests/p0 --project=chromium
```

Config: `workers 1`, `retries 1`, `timeout 300000`. The `setup` project (login, about 14 s) runs first in every pass.

| Run | Start | Wall time | Result |
|---|---|---|---|
| 1 | 08:15:22 | 5:06.14 | 10 of 10 tests green, no retry |
| 2 | 08:21:02 | 5:06.67 | 10 of 10 tests green, no retry |
| 3 | 08:26:21 | 5:52.05 | 10 of 10 tests green, FLEET-146 failed first attempt, passed on retry 1 |

Per-test duration in seconds (Playwright reports this per test, setup excluded):

| Test | Run 1 | Run 2 | Run 3 |
|---|---|---|---|
| FLEET-142 | 29.2 | 36.2 | 38.4 |
| FLEET-144 | 33.4 | 31.8 | 31.2 |
| FLEET-62 | 33.9 | 34.1 | 32.9 |
| FLEET-160 | 17.0 | 16.7 | 16.9 |
| FLEET-150 | 31.0 | 31.0 | 29.5 |
| FLEET-145 | 33.9 | 32.4 | 33.2 |
| FLEET-146 | 41.0 | 41.4 | 43.7 (failed), 42.2 (retry) |
| FLEET-148 | 33.0 | 30.2 | 31.3 |
| FLEET-168 | 6.0 | 5.7 | 5.8 |
| FLEET-172 | 32.0 | 31.7 | 31.0 |

Logs: `/tmp/opencode/gate-run-{1,2,3}.log` (scratch, not kept in the repo).

## The one failure (run 3, FLEET-146)

First attempt failed in `verifyJobDeleted` at `accesMenuSelection(..., 'Workloads', 'Jobs')`: `scrollIntoViewIfNeeded` timed out waiting for the "Workloads" menu entry. The failure screenshot shows the Rancher dashboard with a full-page "Network Error" screen (Home and Reload buttons). So the Rancher UI itself lost a request; the test logic was not wrong. The retry passed in 42.2 s. Screenshot and video from that attempt were kept by Playwright under `test-results/` (not committed).

Cypress has the same exposure to a Rancher "Network Error" page; this is an environment flake, not something the port introduced. It was seen once in 30 test executions.

## Scoring against the PLAN section 13 table

| Metric | GO | NO-GO | Measured | Verdict |
|---|---|---|---|---|
| 10 of 10 green, three runs | yes | persistent failure | 10 of 10 final-green in all 3 runs; run 3 needed 1 retry | GO (with the retry caveat) |
| Flake rate | 10 percent or less | above 25 percent | 1 first-attempt failure in 30 executions = 3.3 percent | GO |
| Wall time per test | 1.5x Cypress or less | above 3x | 0.6x to 0.8x on the 3 tests with a Cypress baseline (table below) | GO |
| Conversion effort | 45 min per test or less | above 2 h per test | Slice 2: 7 tests in 51 min. Slice 3: 2 tests in 21 min. Slice 1: 1 test in about 1.5 h (paid for the helper layer) | GO for tests once helpers exist; see caveats |
| Trace usable on every failure | yes | no | The single failure had screenshot, video and trace artifacts, and the screenshot identified the cause at once | GO (1 failure observed) |

### Cypress baseline (only 3 tests were measured, owner skipped the rest)

Cypress 15.21.1, Electron headless, same Rancher, `GREPTAGS=@fleet-NN`, single run each (2026-12-03).

| Test | Cypress | Playwright (mean of 3 runs, successful attempts) | Ratio |
|---|---|---|---|
| FLEET-62 | 56.6 s | 33.7 s | 0.60 |
| FLEET-146 | 50.2 s | 41.5 s | 0.83 |
| FLEET-172 | 54.1 s | 31.6 s | 0.58 |

The Cypress figures are single runs and include Cypress per-spec startup; the Playwright figures are per-test durations from a shared worker with a pre-authenticated session. Treat the ratio as indicative, not exact. A full-suite Cypress run of the same 10 tests was not made.

## Caveats the owner should weigh

- Conversion effort: the 45 min per test figure holds only after the helpers exist (`env`, `nav`, `ui`, `table`, `fleet`, `yaml`). The helper layer and the first test cost about 1.5 h. Helpers were written by the worker model and needed live debugging; none of the live failures were caught by `tsc` or by the two reviewers.
- Worker accuracy: the worker misdiagnosed 3 of 4 failures in slice 1. The orchestrator had to verify each diagnosis against page snapshots, `kubectl` and traces. See `docs/retro-P1.md`.
- Test behavior kept from Cypress on purpose: `deleteAllFleetRepos` wipes every GitRepo in `fleet-local` and `fleet-default`, so the suite is unsafe on a Rancher anyone else uses.
- Coverage: FLEET-147 was dropped (needs `cy.exec` and a GitHub token). FLEET-142 was ported without the Cypress `before` hook, because that hook rewrites the shared `known-hosts` configmap.
- Shared state: the tests run serially (`workers 1`) on one Rancher. Parallelism was not evaluated.
- `retries: 1` is configured. Run 3 shows the retry hid one environment failure, which is the intended use but should be visible in any CI summary.
- Page objects, shared fixtures and a runner script (`scripts/start-playwright-tests`) were not built. They are optional follow-ups.
- Only 10 of the Cypress p0 tests were ported. The rest of the suite is untouched.

## Decision

Owner decision 2026-12-04: **GO**. Against the plan table, all five rows are GO. The weak points are the one environment flake in run 3 and the small Cypress baseline (3 of 10 tests, single runs).

Proposed commit for this file: `docs(playwright): add poc comparison report` (C12). The owner commits.

# Worklog

Owner of this file: orchestrator. One entry per blueprint round. Times are local (CET).

| Date | BP | Worker | Reviewers | Rounds | Verdict | Notes |
|---|---|---|---|---|---|---|
| 2026-12-03 | BP-00 opencode.json | qwen3.6 | glm5.3-flash, deepseek-v4-flash | 1 | PASS | JSON identical to blueprint. |
| 2026-12-03 | BP-02 tsconfig.json | qwen3.6 | glm5.3-flash, deepseek-v4-flash | 1 | PASS | Matches blueprint exactly. |
| 2026-12-03 | BP-03 .gitignore, .env.example | qwen3.6 | glm5.3-flash, deepseek-v4-flash | 1 | PASS | Files lack a trailing newline (low, ignored). |
| 2026-12-03 | BP-01 package.json, deps | qwen3.6 | orchestrator gate only | 1 | PASS | `@playwright/test` 1.65.2, `typescript` 7.0.2, `dotenv` 18.0.10, `@types/node` 26.6.11. No other packages. |
| 2026-12-03 | BP-01b chromium | qwen3.6 | orchestrator gate only | 1 | PASS | Orchestrator re-ran the launch check: `launched 159.0.8154.6`. The worker report omitted that line. `tsc --noEmit` reports TS18003 (no inputs) until the first `.ts` file exists. |
| 2026-12-03 | BP-04 playwright.config.ts | qwen3.6 | orchestrator gate only | 1 | PASS | Content matches blueprint. Worker returned no text report; orchestrator read the file. Reviews for BP-01, 01b, 04, 05, 06 are batched for a single glm + deepseek pass at the end of wave 4. |
| 2026-12-03 | BP-05 helpers/env.ts | qwen3.6 | orchestrator gate, deepseek-v4-flash | 3 | PASS | Round 1 returned `true` for empty or unparsable versions. The Cypress source returns `false`. The blueprint was wrong (orchestrator error), corrected, and qwen fixed it in round 2. Round 3: deepseek found that the regex lacked the Cypress `\/` anchor. The orchestrator had told qwen to keep it without the slash, so that was also an orchestrator error. Fixed to `/\/2\.(\d+)/`. |
| 2026-12-03 | BP-06 tests/auth.setup.ts | qwen3.6 | glm5.3-flash, deepseek-v4-flash | 1 | PASS | Selectors and login response regex match the cypress-library `login` command. Live run waits for BP-07 and a Rancher. |
| 2026-12-03 | BP-06b first login + welcome modal | qwen3.6 | glm5.3-flash, deepseek-v4-flash | 2 | PASS | Live failure of BP-07: a fresh Rancher shows the first-login screen, which BP-06 did not handle. The worker first reported "Rancher unreachable", which was wrong (`/ping` 200, page rendered). Round 2 fixed the bare `catch` in `helpers/ui.ts` (both reviewers, HIGH) and added a visibility assert before the normal-login fill. Worker deviation accepted: `getByRole('textbox', { name: 'Password' })` replaces `getByTestId('local-login-password')`, because the testid sits on a wrapper div. Orchestrator re-ran the smoke spec: 2 passed. The first-login branch was proven by the worker only (Rancher is now initialized). Open, unproven: reviewers say Cypress waits 2s after closing the modal and the Playwright port does not; terms click at `{x:5,y:5}` vs Cypress `click('left')`. |
| 2026-12-03 | BP-07 tests/smoke/login.spec.ts | qwen3.6 | glm5.3-flash, deepseek-v4-flash | 1 | PASS | `.env` created by the worker (gitignored). Spec goes to `/dashboard/home` (BP-07 said `/`, `/` redirects). |

## Reviewer notes

- deepseek-v4-flash flagged `docs/BLUEPRINTS.md` and `docs/PLAN.md` as files outside the worker blueprints. Those are orchestrator-owned, so the finding is invalid. Reviewer prompts should say that orchestrator docs under `docs/` are out of scope.

## Cypress baseline (same Rancher 2.16 head, Fleet 0.17.0, 1 downstream)

Command shape: `RANCHER_URL=... RANCHER_USER=admin RANCHER_PASSWORD=password RANCHER_VERSION=head/2.16 npx cypress run -C cypress.config.ts --config video=false --spec cypress/e2e/unit_tests/p0_fleet.spec.ts` from `repos/fleet-e2e/tests`. Cypress 15.21.1, Electron 138 headless.

| Test | Cypress result | Wall time | Note |
|---|---|---|---|
| FLEET-62 | pass | 56.6 s | First line of the spec ran. |

Lesson: `--env grepTags="@fleet-62"` did not filter. The plugin maps the `GREPTAGS` environment variable to `expose.grepTags`, so the spec file ran its next tests (FLEET-6, FLEET-7, private repos without credentials; both failed). The run was killed by hand after FLEET-62. Use `GREPTAGS=@fleet-62` for the next baselines. Log: `/tmp/opencode/cypress-baseline-62.log` (scratch).

## Slice 1 (FLEET-62), 2026-12-03

| BP | Worker | Reviewers | Rounds | Verdict | Notes |
|---|---|---|---|---|---|
| BP-08 supportsAppBundles | qwen3.6 | orchestrator gate | 1 | PASS | Regexes identical to Cypress. |
| BP-09 nav.ts | qwen3.6 | glm, deepseek | 1 | PASS (findings pending) | Missing why-comments on `.first()`; namespace option click is page-wide. |
| BP-10 ui.ts additions | qwen3.6 | glm, deepseek | 2 | in progress | Round 1 anchored `clickButton` with `^label$`, stricter than `cy.contains` (substring). The worker blamed `.btn` not matching `<a>`, which was wrong. Round 2 fixed it. Both reviewers had flagged it. |
| BP-11 table.ts | qwen3.6 | glm, deepseek | 2 | in progress | Round 1 used `any` and try/catch as an if. Fixed. Open findings: `verifyTableRow` only checks attached (Cypress: not empty); empty-state check reads whole body text, which includes hidden text. |
| BP-12 fleet.ts | qwen3.6 | glm, deepseek | 1 | in progress | `fleetNamespace` option unused. |
| BP-13 FLEET-62 spec | qwen3.6 | none yet | 3 | FAIL | Live run: the GitRepo was created without `paths`, so 17 bundles were created instead of 1. The worker called this "environment pollution", which was wrong (verified with kubectl: the GitRepo spec has no `paths`). |

Process violation: the BP-13 worker ran `git stash` although every blueprint forbids git writes. `git stash list` is empty and the working tree is intact. Added to the diagnostic prompt as an explicit ban. The common rules in `docs/BLUEPRINTS.md` list stash only implicitly; add it.

### Slice 1 result (2026-12-03, 13:29 to 13:31)

FLEET-62 green twice on the same Rancher 2.16 head (Fleet 0.17.0) with the Playwright port. `tsc --noEmit` clean, no banned patterns.

| Run | Test line | Whole run (incl. setup) |
|---|---|---|
| Playwright 1 | 33.2 s | 48.0 s |
| Playwright 2 | 31.0 s | 45.4 s |
| Cypress baseline | 56.6 s | not measured (log kept in scratch only) |

Root causes found live, in order:
1. `clickButton` used `^label$` anchors; Cypress `cy.contains` is a case-sensitive substring match (found by both reviewers, the worker blamed `.btn` vs `<a>`, wrong).
2. Path input: `clear()` + `fill()` dropped the value, `pressSequentially` dropped leading characters while the row re-rendered. The GitRepo was created with no `paths`, producing 17 bundles instead of 1 (the worker called this "environment pollution", wrong, verified with `kubectl`). Fix: `toPass` retry of `fill('')` + `pressSequentially(path, { delay: 50 })` + `toHaveValue(path)`; 3/3 repeats in the diagnostic.
3. Row selector `sortable-table-N-row` exists once per tab panel on the GitRepo detail page (4 matches). Fixed by taking the first match for the wait and joining all matches' text for the assertion, as jQuery `.text()` does.

Worker accuracy this slice: the worker misdiagnosed 3 of 4 failures (`.btn` vs `<a>`, "pollution", "no variant works"). Orchestrator evidence (page snapshot, `kubectl`, trace) was needed each time. One forbidden `git stash` by a worker (no damage).

### Slice 1 close (2026-12-03, 13:41)

Final reviews by glm and deepseek triaged. Applied: `.first()` on the repo-link click, regex escaping for bundles, resources and empty-state messages, missing why-comments. Skipped (Cypress parity or low risk): `typeValue` clear+fill, `toBeHidden` vs `toHaveCount(0)`, `deleteAllFleetRepos` wiping all repos in fleet-local and fleet-default (same as Cypress, needs a dedicated Rancher). Re-run after the delta: orchestrator-verified `tsc` clean, no banned patterns, FLEET-62 green (30.7 s, whole run 45.3 s), no GitRepo left on the cluster. Third green run in total.

## Slice 2 (FLEET-144, 145, 146, 148, 160, 168, 172), 2026-12-03, 13:58 to 14:49

Blueprints BP-14 to BP-21 plus BP-22 (case-sensitive text matching). All eight specs pass live on Rancher 2.16 head (Fleet 0.17.0). `tsc --noEmit` clean, no banned patterns. Final serial runs: 145, 146, 148, 172 and 62 in one batch (6 passed, 3.1 min including setup); 144, 160 and 168 in another batch (168 failed once, see below, then passed 3 of 3 with `--repeat-each=3`).

| Test | Playwright | Cypress baseline |
|---|---|---|
| FLEET-146 | 38.3 s | 50.2 s |
| FLEET-172 | 31.9 s | 54.1 s |
| Others | 30 to 34 s | not measured |

Root causes found live, in order. Each was diagnosed by the orchestrator from page snapshots and traces, then fixed by a qwen delta:
1. `getByText('local')` is case-insensitive in Playwright; Cypress `cy.contains` is case-sensitive. It resolved to a hidden `<title>Local Cluster icon</title>`. Fix: `containsText()` regex helper (BP-22). First version broke FLEET-62 because the heading text has non-single whitespace between nodes; second version tolerates whitespace and stays case-sensitive.
2. `filterInSearchBox` used `fill()` on the 2.16 contenteditable query box; the filter never applied. Fix: select-all, Delete, `pressSequentially`, assert typed text, inside `toPass`.
3. Security checkbox locator matched two elements; Cypress reads the first. Fix: `.first()` with parity comment.
4. `open3dotsMenu` clicked the `div.dropdownTarget` container (first entry, "Edit Config") instead of the option. Cypress `contains` yields the deepest element. Fix: `.getByText(containsText(selection))` inside the menu container.
5. `open3dotsMenu` Force Update: early return skipped the final assertion, and the retry clicked even when the label already read `Update`. Both fixed to match Cypress.

Review round (glm, deepseek). Applied: `deleteAllFleetRepos` in the 160 and 168 `beforeEach` (Cypress runs it for every test), missing `.first()` comments in 172, a short detach wait after the Force Update confirm click (Cypress `cy.wait(500)`), menu-open assertion in the `checkNotInMenu` branch, empty-box assertion in `filterInSearchBox`. Skipped as Cypress parity or rejected with evidence: generic page-wide assertions (same in Cypress), the "jQuery `.attr()` reads all elements" claim (it reads the first), welcome-modal persistence (all specs pass with `goto('/')` in `beforeEach`), conditional namespace-dropdown close (works live).

Open items:
- FLEET-168 failed once after the delta round: `main` was empty at failure time, so the Edit YAML page had not rendered within 10 s. Passed 3 of 3 immediately afterwards. Not root-caused; treat as a flake until it recurs. Config has `retries: 1`.
- 144, 160 and 168 have no Cypress baseline yet.
- `deleteAllFleetRepos` still wipes every GitRepo in `fleet-local` and `fleet-default`; `simple-chart-secret` from FLEET-172 is left behind and the next test's `beforeEach` removes it. Needs a dedicated Rancher in real use.

Worker accuracy this slice: first-pass specs for 144, 145/146/148, 160, 168 and 172 all needed deltas from live runs; none of the live failures were visible to `tsc` or the reviewers. Reviewers found real fidelity gaps (missing `deleteAllFleetRepos`, weakened 148 assertions) but also proposed several changes that contradicted Cypress behavior.

## Slice 3 (FLEET-142, FLEET-150), 2026-12-03, 15:16 to 15:37

Blueprints BP-23 to BP-26. Both tests pass live on Rancher 2.16 head (Fleet 0.17.0). `tsc --noEmit` clean, no banned patterns. Regression batch (62, 144, 160, 168, 172) green after the TLS and YAML changes (6 passed incl. setup, 2.1 min). Final batch after review deltas: 142 and 150 green (3 passed, 1.4 min).

| Test | Playwright | Cypress baseline |
|---|---|---|
| FLEET-142 | 38.3 s | not measured (owner: skip baselines) |
| FLEET-150 | 29.9 to 31.7 s | not measured |

Owner decisions applied: `deleteAllFleetRepos` stays as in Cypress (wipes all repos in `fleet-local` and `fleet-default`); no Cypress baselines for the remaining tests; 1 retry accepted for the FLEET-168 flake; Cypress-to-Playwright translation table and live-run-before-review added to `docs/BLUEPRINTS.md`.

Orchestrator gate found two bugs before any live run, neither visible to `tsc`:
1. `helpers/yaml.ts`: the `page.evaluate` callbacks used a module-level const. Module variables are not serialized into the browser, so every call would throw `ReferenceError`. Fixed by passing the selector as an argument.
2. `helpers/fleet.ts`: the certificate was typed only when the option text equalled `Specify additional certificates`. The real option is `Specify additional certificates to be accepted`, so the cert would never have been typed. Cypress types it always (its `if ((tlsOption = ...))` is an assignment). Fixed to `if (tlsCertificate)`.

Live failure: FLEET-142 timed out on `TLS Certificate Verification`. I wrote the BP-23 blueprint with the TLS block between the first and second `Next`, which is wizard step 3. In Cypress it comes after both `Next` clicks (step 4). Orchestrator error; the page snapshot showed "Create: Step 3". Fixed by moving the block.

Review round (glm, deepseek). Applied: throw on missing editor element in `yaml.ts` (both reviewers), cert path anchored to repo root instead of `process.cwd()` (both reviewers), why-comments, comment on the dropped `force` click in the 2.11 branch. Skipped as Cypress parity or low value: vacuous-negative check in 142 (same as Cypress), CodeMirror lookup duplication, scroll-position retry, `-1` indexOf scroll fallback (Cypress identical), `/\/2\.11/` format (same as Cypress), TLS dropdown-open assertion. Not applied: removing the unused `fleetNamespace` option (documented since slice 1).

Deviation from Cypress: the FLEET-142 `before` hook (rewrites the shared `known-hosts` configmap from a `known_hosts` fixture) is omitted. The port changes no known-hosts data.

Worker accuracy: the BP-24 and BP-26 specs matched Cypress on first pass (live-verified for 150 without a delta; 142 failed only because of my blueprint). BP-23 and BP-25 each shipped one real bug that only a read of the code found.

Leftover on the cluster after the last run: `local-150-gitjob-cloudprovider-toleration` (Cypress has no cleanup either; the next test's `beforeEach` removes it).

## Gate runs, 2026-12-04, 08:15 to 08:32

Three consecutive full runs of `npx playwright test tests/p0 --project=chromium` on Rancher `v2.16.0-35d6792-head` (Fleet 0.17.0). Wall times 5:06.14, 5:06.67, 5:52.05. 10 of 10 tests green in every run; run 3 FLEET-146 failed its first attempt on a Rancher "Network Error" page and passed on retry. Scored in `docs/POC-REPORT.md`.

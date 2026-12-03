# Retrospective: phase 1 and slices 1 to 3 (2026-12-03)

Sources: `docs/WORKLOG.md`, `docs/BLUEPRINTS.md`, live runs on Rancher `v2.16.0-35d6792-head` with Fleet 0.17.0 and one downstream. Written by the orchestrator. Decisions at the end are for the owner.

## 1. Delivered versus planned

- Shortlist of 10 tests: all 10 ported and green (62, 142, 144, 145, 146, 148, 150, 160, 168, 172) as of slice 3 (15:37). 147 was dropped in the plan (`cy.exec` plus a GitHub token). FLEET-142 is ported without the Cypress `before` hook (it rewrites the shared `known-hosts` configmap). Slice 3 added TLS options to `addFleetGitRepo` and `helpers/yaml.ts` (CodeMirror 5/6 read, set, scroll).
- Code on disk: about 790 lines of helpers (`env`, `nav`, `ui`, `table`, `fleet`), about 345 lines of specs and auth setup, 41 lines of config. Cypress for comparison: `p0_fleet.spec.ts` has 915 lines and `commands.ts` 1925 lines. The numbers are not comparable, because only part of the Cypress helpers was ported.
- Blueprints: BP-00 to BP-22, plus BP-01b, BP-06b and BP-22b. Every one needed at least a live run. About half needed one or more delta rounds.
- All code, config and scripts were written by `helmcode/qwen3.6`. The orchestrator wrote no product code. The orchestrator did write `docs/` (blueprints, worklog, this retro), which departs from the plan's "workers write docs" line.
- Wall time: first commit 12:03, slice 2 closed 14:49 on the same day. Phase 1 plus slice 1 took roughly the first half, slice 2 (7 tests) took 51 minutes. Slice 2 was faster mostly because slice 1 had already built the shared helpers, but that is not proven: slice 2 also spent most of its time fixing shared helpers (see section 3).
- Paid tokens for the orchestrator: not measured. No figure is claimed.

## 2. Playwright versus Cypress, measured

Same Rancher, one run each, not repeated. Playwright times are the test line only. The setup project (login, 13.5 s) runs once per run and is excluded.

| Test | Playwright | Cypress |
|---|---|---|
| FLEET-62 | 30.7 to 33.2 s (3 runs) | 56.6 s |
| FLEET-146 | 38.3 s | 50.2 s |
| FLEET-172 | 31.9 s | 54.1 s |

- Three comparisons, all Playwright faster by 24 to 41 percent. Too few runs to call it a rate. The Cypress runs include Electron start and the file-level login in `beforeEach`; that is part of how Cypress works here, but it is a different measurement from the Playwright test line.
- No Cypress baseline for 144, 145, 148, 160 and 168.
- Debugging was clearly better on the Playwright side: `error-context.md` (page snapshot), traces and the failing locator with the call log let the orchestrator find each root cause in minutes. This is the strongest finding for the move.
- One flake seen: FLEET-168 failed once (Edit YAML page not rendered in 10 s), then passed 3 of 3. Not root-caused.

## 3. What actually cost time: semantic gaps, not syntax

Every live failure was a behavioral difference between Cypress and Playwright, not a missing API. None of them was visible to `tsc`, the grep gates or the two reviewers.

1. `cy.contains(text)` is a case-sensitive, whitespace-normalizing substring match that returns the first, deepest, visible match. `getByText(string)` is case-insensitive and also matches hidden nodes. This broke `clickButton`, `accesMenuSelection`, the three-dots menu and more. Fixed once with `containsText()` (after a first version that broke FLEET-62 on whitespace).
2. Typing: Cypress `.type()` sends real keystrokes. `fill()` is dropped or ignored by Rancher inputs that re-render (path input in the GitRepo wizard, the 2.16 contenteditable table query box). Fixed with `toPass` plus `pressSequentially`. The GitRepo was created without `paths` and 17 bundles appeared instead of 1.
3. jQuery semantics: `.attr()` reads the first matched element, `.text()` joins all matched elements. Playwright strict mode throws instead. Needed `.first()` with a comment or a joined text.
4. Duplicate test ids: `sortable-table-N-row` exists once per tab panel on the GitRepo detail page.
5. Cypress branching on `$body.find(...)` is replaced by explicit waits. Cypress `cy.wait(500)` has no clean equivalent; each one needs a reasoned replacement.

These are recurring classes. Each fix landed in a helper, so later tests should hit them less. That is a hypothesis for slice 3, not a result.

A risk of the 1:1 port: it copies Cypress's weak assertions too (page-wide generic text checks, a swallowed popup check in Force Update, `deleteAllFleetRepos` wiping every repo in `fleet-local` and `fleet-default`). The port needs a dedicated Rancher; this was kept on purpose for parity.

## 4. Orchestrator-caused errors (mine)

1. BP-05: the blueprint said `rancherAtLeast` returns `true` for an empty version. Cypress returns `false`. Worker followed the wrong blueprint.
2. BP-05: I told the worker to keep the version regex without the `\/` anchor. Cypress has it. Found by deepseek.
3. BP-06: no first-login handling. A fresh Rancher shows the first-login screen. Found only on the first live run. Added as BP-06b.
4. BP-07: the smoke spec went to `/`, which redirects. Needed `/dashboard/home`.
5. BP-13: spec used `tags` where Playwright wants `tag`. The worker left it.
6. BP-22: the first `containsText` used single-space matching against raw text, and broke FLEET-62. Second version splits on whitespace and joins with `\s+`.
7. Design gap: I did not know up front that Playwright `getByText(string)` is case-insensitive and that `cy.get(sel).contains(text)` means "deepest matching element". Both appeared only live. A blueprint line translating Cypress commands to Playwright, written before slice 1, would have saved two debug cycles.
8. The common rules listed git writes only implicitly. A worker ran `git stash` (no damage). `stash`, `restore` and `clean` are now explicit in the ban list.
9. The FLEET-168 flake was not root-caused.
10. BP-23 (slice 3): I put the TLS block on wizard step 3. Cypress has it after both `Next` clicks (step 4). FLEET-142 failed live; the page snapshot said "Create: Step 3". I had not read the Cypress step order before writing the blueprint.

Slice 3 evidence for the translation table: the table written after slice 2 did not prevent a worker bug it covers poorly. `page.evaluate` closures capturing a module const would have thrown at runtime; no rule in the table mentions it. Add: "evaluate callbacks get everything as arguments".

## 5. Worker accuracy (qwen3.6)

- Slice 1: misdiagnosed 3 of 4 live failures (`.btn` versus `<a>`, "environment pollution", "no variant works"). Each was corrected with `kubectl`, snapshot or trace evidence from the orchestrator.
- Slice 2: first-pass specs for 144, 145/146/148, 160, 168 and 172 all needed deltas from live runs. The BP-20 worker inlined the three-dots menu instead of using the helper, and weakened the FLEET-148 assertions (`toBeAttached` on a `.first()` instead of exactly 2 rows; `not.toBeVisible` instead of count 0). My gate against the Cypress source caught both. One worker report omitted the Chromium launch line (BP-01b); another returned no text (BP-04).
- Where it did well: mechanical edits with a precise spec (`containsText` swap across 6 files, `.first()` comments, regex escaping) and fixes with a live scratch spec to verify. Precise one-file deltas with an acceptance command worked reliably.
- Pattern: the worker's report is a claim. Every live-failure cause was verified by the orchestrator before a fix was dispatched.

## 6. Reviewers (glm5.3-flash, deepseek-v4-flash)

- Useful for fidelity to Cypress source: both caught the `clickButton` anchor bug, the bare `catch`, the missing `deleteAllFleetRepos` in two specs, and weakened 148 assertions.
- Useless for UI-behavior bugs: none of the five slice 2 root causes was found by either reviewer. They were found by live runs.
- Noise: in slice 2 deepseek returned 15 findings, about half rejected as Cypress parity, wrong, or contradicting the Cypress source (for example "`.attr()` reads all elements"). Applied findings were small. glm's 5 findings were mostly accurate and two were applied.
- Reviewer prompts must state that `docs/` is orchestrator-owned (first-round false positive).

## 7. What worked, what did not

Worked:
- One file, one acceptance command per blueprint. Worker diffs stayed small and reviewable.
- Mechanical gates (`tsc`, banned-pattern grep) were cheap and caught `any`, `waitForTimeout` and type errors.
- Live runs serialized by the orchestrator. Workers never ran live tests, so the shared Rancher stayed consistent.
- Scratch diagnostic specs verified by the worker for filter and menu fixes.

Did not work:
- Reviews before live runs. The expensive bugs only appear live.
- Batching several blueprints per wave: later waves needed reworking when an earlier helper changed (`containsText`, `open3dotsMenu`).
- Trusting worker diagnosis.

## 8. Limits of this result

- One Rancher version (2.16 head), one Fleet version, no CI run, no parallel run, no flake rate (`retries: 1` hides flakes).
- Playwright and Cypress timing from single runs.
- 10 of 10 shortlist tests, but the shortlist is the easy part of the suite: no cy.exec, no private repos, no downstream clusters.
- Tests not covered by the shortlist (SSH auth, private repos, rbac, upgrade, hardened) need `cy.exec`, kubectl or secrets and are out of scope. Anything depending on `@rancher-ecp-qa/cypress-library` must be re-implemented. That library is Cypress-only.
- The paid orchestrator effort is not measured.

## 9. Decisions (owner, 2026-12-03)

1. Slice 3 (142, 150): done, both green. See section 1.
2. Cypress baselines for 144, 145, 148, 160, 168, 142, 150: skipped by the owner. Speed claim stays at 3 comparisons.
3. FLEET-168 flake: accept under `retries: 1`.
4. `deleteAllFleetRepos`: kept as in Cypress. The Rancher is shared and never dedicated, so this wipes every repo in `fleet-local` and `fleet-default` before each test. Real risk if the suite is ever run against a shared instance.
5. Translation table and live-before-review: added to `docs/BLUEPRINTS.md`. Slice 3 used both.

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


---

# Retrospective: phases 3 and 4 (2026-12-04)

Sources: `docs/WORKLOG.md` (Phase 3 entries, BP-30, BP-31), `docs/BLUEPRINTS.md` (BP-27 to BP-33), live runs on Rancher `v2.16.0-35d6792-head`, Fleet 0.17.0, one downstream. Written by the orchestrator. Decisions at the end are for the owner.

## 1. Delivered versus planned

- Owner layout changes: the eight `tests/p0/*.spec.ts` files became one `tests/p0_fleet.spec.ts` (BP-27). Login moved to `global-setup.ts` and the setup project was removed (BP-28). The six helper files became one `support/commands.ts`, like Cypress (BP-31, owner order: "1 sole file").
- Root-cause fix for dropped keystrokes (BP-30). The `toPass` retry loops that had hidden the bug since slice 1 are gone.
- Private-repo tests ported (BP-32, BP-33): FLEET-6, 7, 98, 191 (HTTP) and 2, 3, 4 (SSH). `tests/p0_fleet.spec.ts` now lists 17 tests (27 Cypress p0 cases exist, counting the data-driven ones; 147 stays dropped).
- Live status at 13:13: the original 10 tests are 10 of 10 green with `--retries=0` (3.5 to 3.6 min, before BP-30 it was 5.1 min). Of the 7 new tests, 4 are green (7, 191, 2, 4) and 3 are red (6, 98, 3).
- ESLint `no-floating-promises` (BP-29): working. `typescript-eslint` does not support TypeScript 7 and the alias option A did not work (section 3), so the owner chose to downgrade `typescript` to `^6.0.3` (16:27). `npm run lint` reports no findings; the rule was proven live with a temporary un-awaited `page.goto`.
- Reviewers have run on BP-27, 28, 30, 31 scope. They have not run on BP-32 and BP-33.
- Nothing from phases 3 and 4 is committed.

## 2. The typing bug: a root cause instead of a workaround

- The owner saw "imple" instead of "simple" in a headed run. The cause had been present since slice 1 and was hidden by a retry loop that I accepted.
- Probes (scratch spec, live): after "Add Path" Rancher re-renders the whole form about 90 ms after the click (DOM mutations at 36 to 38 ms and at 89 ms) and resets the new input to the empty model value. Keys typed before the second render are wiped. Typing "simple" right after the click gave "imple" in 4 of 4 runs. With 200 ms of quiet DOM before typing, 8 of 8 runs gave "simple". The input node was the same node the whole time, so it was not a detach.
- Fix: one helper, `waitForDomQuiet`. It is used before typing in "Add Path", after the namespace dropdown closes, before the table filter, and (found later, section 3) before the Git Authentication click.
- The same race explained the FLEET-142 failure in the merged file (text typed into the open namespace dropdown instead of the table filter).
- Result: 12 of 12 probes, then two full runs 10 of 10 with `--retries=0`. Each test is about 10 s faster, because the retries are gone.
- Both reviewers asked to bring the `toPass` loops back. Rejected: the probes and the full runs show the loops are not needed, and they would bring back the workaround that hid the bug.

## 3. Orchestrator-caused errors (mine)

1. Slice 1: I accepted a retry loop as the fix for dropped keystrokes without finding the cause. It hid a race for two days. The owner found it by watching a headed run.
2. BP-29: I recommended the `typescript6` alias for `typescript-eslint` without testing how it loads TypeScript. It requires the package named `typescript`, so an alias is never used, and npm rejected the install on the peer range. The owner chose my recommendation and it did not work.
3. BP-32: the worker removed one of the two `Next` clicks in `addFleetGitRepo` (Cypress clicks `Next` twice before authentication and TLS). I read the new `gitRepoAuth` function but not the full diff of `addFleetGitRepo`. All 7 tests failed on it, and 142 and 144 (TLS) would have failed too. Found live, not by `tsc`.
4. BP-32 again: right after the last `Next` the Advanced step re-renders, and a click on "Git Authentication" during that opens nothing (0 options in a probe, 5 after `waitForDomQuiet`). This is the BP-30 race in a new place. I had not turned the BP-30 finding into a rule for "any action right after a wizard step change".
5. A chat message after the last run said "none of the three is a port bug, they are credential or environment problems". That was a conclusion without a control run. The owner says these tests pass locally. The claim is withdrawn, see section 6.

## 4. Worker accuracy (qwen3.6)

- BP-30: first version of `waitForDomQuiet` started the quiet timer only after the first mutation, so on a static page it waited the full 5 s. Caught by my read of the diff.
- BP-32: the worker report said "Deviations from blueprint: none" while a `Next` click was missing. A worker report is a claim; `tsc` and the grep gates cannot see behavior.
- BP-32: the SSH branch used focus, clear and `pressSequentially` (slow for a multi-line key, not verified) instead of the blueprint's `fill` plus `toHaveValue`. Fixed with a delta.
- BP-33: FLEET-6 (GitLab) would have been skipped, because the worker skipped when the user variable was empty and GitLab has no user by design. Caught by my read before the live run.
- Where it did well: BP-31 (merge six files into one, 966 lines, diff-checked by sorted-line comparison, 10 of 10 green after) and all single-file deltas with an acceptance command.

## 5. Reviewers (glm5.3-flash, deepseek-v4-flash), phase 3 scope

- Applied: clear the `maxMs` timer and guard a null `document.body` in `waitForDomQuiet`; 30 s timeout on the `banner-title` check in `global-setup.ts`; `mkdirSync('playwright/.auth')` for a fresh clone; `toContainText('ALL')` in FLEET-160; header note for the 142 and 144 deviations. Real findings, small.
- Rejected: restoring `toPass` loops, `force` fallbacks, a second dropdown-close attempt, shared constants, `requireEnv` in the config, a login retry. Reasons are in `docs/WORKLOG.md`.
- Again: neither reviewer found any of the live failures of phase 4 (missing `Next`, the Advanced-step race). Reviews come after live runs, as already decided.

## 6. Open problem: FLEET-6, 98 and 3

State from the last live run (13:10 to 13:13, secrets from `~/.secrets/export-git-keys.sh` sourced in the same shell):

- FLEET-6 (GitLab, HTTP): GitRepo condition `GitPolling=False`, message "authentication required: HTTP Basic: Access denied".
- FLEET-98 (Azure, HTTP): `Stalled=True`, the Azure page says "Access Denied: The Personal Access Token used has expired".
- FLEET-3 (Bitbucket, SSH): the App Bundles list shows Error: "We have moved our SSH host to ssh.bitbucket.org. The old host bitbucket.org doesn't accept SSH connections".
- FLEET-7, 191 (GitHub HTTP) and 2, 4 (GitLab, GitHub SSH) pass.

These messages come from the providers. They are evidence of what the Git servers answered, not of why the answer differed from the owner's local runs. The owner reports these tests pass locally (Cypress). Both statements cannot be true for identical inputs, so something differs between the two runs, and I have not found it. Not yet checked:

1. Which file and values the owner's shell uses for `export-git-keys`, and whether Cypress gets the same variables as my sourced shell (names only, never values). The Azure token in the sourced file may not be the one used locally.
2. What the Cypress run creates: the auth secret of the GitRepo (key names and value lengths, not values) compared with what the Playwright run creates.
3. A Cypress run of the same three tags with the same shell, to see whether they pass in this Rancher right now. Needs the owner's explicit order.
4. The Bitbucket URL: the Cypress spec has `git@bitbucket.org:...` too, so either Cypress is red on this too or the local run differs (known hosts, a different repo URL).

Nothing about 6, 98 and 3 is called a port bug or an environment problem until one of these is answered.

## 7. What the retro changes in the rules

| Finding | Rule |
|---|---|
| Retry loop hid a race for two days | No `toPass` retry around typing or clicking in `support/commands.ts` unless a probe shows the cause and why a wait cannot fix it. The cause goes in the comment. |
| Race after a wizard step change | Any click or typing right after `Next`, a menu change or a dialog open is preceded by `waitForDomQuiet`. Added to the translation table. |
| Missing `Next` in a shared function | After a worker edits an existing shared function, the orchestrator reads that function's full diff (not only the new code) against the Cypress source before the live run. |
| Worker reported "no deviations" | The worker report is never evidence. Gate is the diff plus the live run. |
| Option A recommended untested | Before recommending a dependency fix, run the exact install in a scratch copy. |
| Cause claimed without control | A statement "environment problem" needs a control run that shows the same input passes elsewhere. Without it the status is "unexplained". |

## 8. Decisions needed from the owner

1. ESLint: decided and done, `typescript` `^6.0.3`. Option A is withdrawn.
2. FLEET-6, 98, 3: order the Cypress control run (item 3 in section 6), and say how the local secrets are loaded.
3. Commit the phase 3 and 4 work before the next batch. The tree has many deletions and moves.

## 9. Control run result for FLEET-6 (2026-12-04, 16:34 to 16:38)

Owner uncommented `GITLAB_PRIVATE_USER` in `~/.secrets/export-git-keys.sh`. Playwright FLEET-6 was re-run with the file sourced: the GitRepo now carries a username (secret holds 7-character username and 13-character password) and still ends in `GitPolling=False`, "authentication required: HTTP Basic: Access denied".

Control: Cypress `p0_fleet.spec.ts` with `GREPTAGS=@fleet-6`, same shell, same Rancher, `.env` of this project. FLEET-6 failed in Cypress too, with the GitRepo in state `Error` and `0/0` ("expected 'Error default-cluster-fleet-6 ... 0/0' to include 'Active'" after 60 s). The port and Cypress behave the same: GitLab refuses this credential. This is not a port bug. The 13-character GitLab password in the secrets file is the likely cause (GitLab HTTP needs a token); that is a hypothesis, not tested.

Side effect of the control run: the Cypress `before all` hooks of FLEET-141 and FLEET-152 also ran (the tag filter does not skip hooks). Both failed at once: `add-known-host.sh` could not move `yq` into `/usr/bin` (permission denied) and `webhook_setup.sh` found no external IP. Neither changed cluster state as far as the exit points show; `known-hosts` configmap was not checked beforehand. GitRepos `default-cluster-fleet-6` and `default-cluster-fleet-98` remain in `fleet-default` until the next test's cleanup. FLEET-98 and FLEET-3 were not run in Cypress.

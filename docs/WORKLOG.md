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

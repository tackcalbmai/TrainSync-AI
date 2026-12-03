# TrainSync AI — HANDOFF

Baseline: 2026-12-03. Public repository state: `2a33eac7965861cb8517bdc936701222a7481675`. Verify current production separately before closing a release gate.

## Current objective
Ship a reliable standalone closed beta for strength programming, logging and progress. Follow the [1.0 scope and acceptance gates](docs/RELEASE_1_0.md). Garmin's automatic watch round trip is a separate release gate, not a blocker for the manual training beta.

## Verified / not verified
- The repository contains PWA screens, authenticated workout drafts, manual FIT import, program/history/progress and the atomic-import candidate, with tests and a [database verification runbook](docs/garmin-atomic-import/README.md).
- At the baseline commit, GitHub CI passed, Browser UX did not pass, and Vercel reported a successful deployment. This does not certify the physical iPhone workflow, a real signed-in import, or the database migration; verify each separately.
- A mock projection is not a real Garmin sync. Use the approved official Training and Activity API paths only; do not infer availability from code or public documents.

## Resume with acceptance checks
1. Inspect the Browser UX failure and distinguish an infrastructure or test failure from a product bug. Reproduce the affected flow before changing unrelated UI.
2. Execute the current B1–B5 acceptance checks as authorized. For FIT, verify idempotence, exact-key versus standalone behavior, rollback and a real isolated smoke test. Do not use user training data as fixtures.
3. Record what works on a consenting test account and a physical iPhone: generate a program, start and log sessions, finish, reload history and confirm the next prescription. Record only non-sensitive results.
4. Proceed to the closed beta only after the documented gates. Do not claim automatic Garmin sync until the separate authenticated real-watch round trip succeeds end to end.

## Local checks
`npm test`, `npm run check`, and the documented [browser verification](docs/BROWSER_VERIFICATION.md). Existing source references: [architecture](docs/ARCHITECTURE.md), [Garmin access](docs/GARMIN_ACCESS.md).

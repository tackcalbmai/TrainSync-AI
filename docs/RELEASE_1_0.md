# Release 1.0 scope freeze — 2026-12-01

Current production: working strength-training MVP, not yet a verified beta. Garmin cloud credentials are external and do not block the manual-training beta.

## Definition of done: standalone closed beta

| Gate | Acceptance evidence | Status at scope freeze |
|---|---|---|
| B1 Account & profile | Test registration, email recovery, profile persistence, account deletion in a separate consenting test account. | Partial: auth implemented, actual email/account lifecycle still to verify. |
| B2 Core training cycle | Create a program; complete consecutive real sessions; reload history; verify next-session prescription, missing measurements and no repeated adaptation. | Partial: deterministic tests and simulated exposures pass, live end-to-end pending. |
| B3 Data integrity | FIT standalone and exact plan match commit in one transaction; duplicate/concurrent retry, stale target and rollback tests; deploy reviewed RPC; real FIT file smoke test. | Candidate in this PR, not applied yet. |
| B4 User experience | One physical iPhone test: generate, start, log, finish, history; EN/RU/LV primary screens; no blocker in this path. | Browser tests pass, actual device pending. |
| B5 Operational safety | RLS/security audit; inspect logs without exposing user records; documented rollback, database export/restore plan and deletion verification; zero unresolved critical defects. | Partial: RLS audit done, operational drill pending. |
| B6 Closed beta | 5 consenting adult testers complete at least 3 sessions each; record defects; close P0/P1 blockers; no claims of clinical validation. | Not started. |

No new catalog expansion, animation overhaul, muscle map, monetization, native app, additional language, or new physiological prediction before these gates pass. Existing features may be repaired if they block a gate. Test count alone does not close a gate. Feature requests go to a post-beta backlog.

## Garmin-enabled release

Separate gate: approved Training and Activity API credentials, actual authorization, real watch round-trip, idempotent ingestion, user revocation, consent/privacy update. Do not claim automatic sync before this passes. No unofficial APIs.

## Cutover

Test candidate SQL in isolated PostgreSQL, verify real schema and grants, apply additive migration, check RPC and security advisor, publish endpoint only after successful migration. No production training records are used as fixtures. Ambiguous FIT matches remain standalone. Only exact explicit-key, non-warmup plan matches are automatically linked; stale or conflicting targets are rejected. Post-import adaptation is best effort, never part of the persistence guarantee. Legacy failed imports are not silently retried. Different encodings of the same activity are outside same-file deduplication.

Rollback: disable imports or restore the previously reviewed safe endpoint; preserve saved records and RPC until requests settle. Stop after B6 and release a closed beta. A public launch is a separate business decision.

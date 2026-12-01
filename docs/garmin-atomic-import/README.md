# Atomic Garmin FIT import prototype

This is executable **staging code, not a deployed Supabase migration**. It supports a manual, standalone strength activity. A database transaction commits the activity, session and sets together; a per-user file-hash unique index and transaction advisory lock prevent a second insertion of the same bytes. Authentication derives ownership from auth.uid(); the function uses SECURITY INVOKER. Failed legacy imports require review instead of creating another session. Unknown loads remain null.

The fixture uses a minimal synthetic schema. Before integrating with the live endpoint: verify actual tables, columns, constraints, RLS/grants and old duplicate rows; back up; reconcile existing orphaned records; extend the candidate to retain actual timestamps, summary fields and revision-checked program links in the same transaction; distinguish authenticated manual uploads from provider-verified activities; run integration tests and database advisors; only then create and apply a proper migration. The existing production path remains unchanged. This prototype does not deduplicate different FIT encodings of the same activity, or a separately logged manual session. No Garmin credentials or production data are used.

References: https://supabase.com/docs/guides/database/functions and https://www.postgresql.org/docs/16/functions-admin.html .

## Live schema audit — 2026-12-01
Administrative access recovered. Read-only inspection verified PostgreSQL 17, 39 migration records, 12 RLS-enabled public tables, existing partial unique (user_id,fit_file_hash) index and unique (user_id,provider_activity_id) constraint. Import/session/set tables have owner-scoped policies; set positions are 1–100, exercise names up to 160 chars, keys up to 180 chars. No completed sessions, set results or import rows were present at the audit, so no known legacy imports require repair at that snapshot. Re-check immediately before deployment. This revised candidate reuses the existing index, preserves recorded set times and selected summary fields, and labels manual uploads unverified. It remains standalone, not linked to plans, and the fixture is not a full clone of production. Do not apply until endpoint cutover, tests of real schema and rollback plan are ready. Manual clients can write their own records; provider provenance must not be trusted solely on the basis of client-set metadata.

## Cutover preflight — 2026-12-01
Rechecked production via read-only aggregate queries: zero FIT imports, zero completed-session rows and zero set-result rows at the query snapshot. Existing program sessions are present. The authenticated role has the required SELECT/INSERT/UPDATE grants on the import and session tables and SELECT/INSERT grants on set results. Recheck all counts at cutover; do not assume the database is empty later.

Release sequence:
1. Preserve existing plan matching and adaptation: implement a revision-checked, owner-scoped transaction for both standalone and matched imports. Never mark a program completed if the transaction fails, and never retry with a second session after an ambiguous response.
2. Test against a representative schema with unique keys, ownership checks, missing measurements, legacy import status, duplicate concurrent requests and competing program completion. Verify no partial writes on any rejected transaction. No production fixtures or personal data in Git.
3. Apply only the reviewed additive RPC migration; verify its grants and definition, run security advisors. Existing endpoint stays live until the new function is ready.
4. Release endpoint with no fallback to the previous non-atomic write path after an uncertain RPC response. Retry by the same file hash. Verify with a dedicated test account and a real FIT fixture; monitor errors without logging the file or sensitive measurements.
5. Rollback: disable new imports or restore the previously reviewed safe endpoint; do not delete stored sessions or remove the RPC while requests are in flight. Inspect ambiguous records before enabling imports again.

The current standalone candidate intentionally does not implement step 1 yet. Therefore no production migration was applied and the production importer has not been switched.

# Atomic Garmin FIT import prototype

This is executable **staging code, not a deployed Supabase migration**. It supports a manual, standalone strength activity. A database transaction commits the activity, session and sets together; a per-user file-hash unique index and transaction advisory lock prevent a second insertion of the same bytes. Authentication derives ownership from auth.uid(); the function uses SECURITY INVOKER. Failed legacy imports require review instead of creating another session. Unknown loads remain null.

The fixture uses a minimal synthetic schema. Before integrating with the live endpoint: verify actual tables, columns, constraints, RLS/grants and old duplicate rows; back up; reconcile existing orphaned records; extend the candidate to retain actual timestamps, summary fields and revision-checked program links in the same transaction; distinguish authenticated manual uploads from provider-verified activities; run integration tests and database advisors; only then create and apply a proper migration. The existing production path remains unchanged. This prototype does not deduplicate different FIT encodings of the same activity, or a separately logged manual session. No Garmin credentials or production data are used.

References: https://supabase.com/docs/guides/database/functions and https://www.postgresql.org/docs/16/functions-admin.html .

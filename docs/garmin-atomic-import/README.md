# Atomic FIT import release candidate

This candidate replaces the old separate session/set/import writes with one owner-scoped SECURITY INVOKER function. Same-file hash lock and existing unique index prevent duplicate commits; plan snapshot and revision are checked under row locks. Exact matched program/workout status changes are in the same transaction. Optional unresolved exercise identities remain unverified. A lost response is retried using the same bytes, not a compensating delete. No automatic Garmin cloud sync. No actual production migration is implied by this commit.

See ../RELEASE_1_0.md for deployment and acceptance gates. SQL tests use synthetic data only. The prototype PR #54 is the predecessor, not a competing release path.

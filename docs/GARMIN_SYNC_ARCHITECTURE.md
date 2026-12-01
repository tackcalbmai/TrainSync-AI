# Garmin integration decisions — 2026-12-01

## Production architecture
Use Garmin Connect Training API for publication and Activity API for delivery of activity data after user authorization. Health API may provide supported recovery metrics after consent. Never infer subjective RIR from pulse, sleep, or HRV. The device syncs with Garmin Connect; TrainSync exchanges data with Garmin Connect. No direct BLE pairing is advertised.

Official documentation:
- https://developer.garmin.com/gc-developer-program/enterprise/training-api/
- https://developer.garmin.com/gc-developer-program/enterprise/activity-api/
- https://developer.garmin.com/gc-developer-program/enterprise/health-api/
- https://developer.garmin.com/connect-iq/articles/core-topics/Mobile_SDK_for_iOS.html
- https://developer.garmin.com/connect-iq/articles/core-topics/Communicating_with_Mobile_Apps.html
- https://caniuse.com/web-bluetooth

## Alternative paths
Connect IQ can implement a separate watch application. Native iOS companion software using the Connect IQ Mobile SDK can exchange messages with that app, but cannot be assumed to provide arbitrary access to native Garmin workout history or native workout scheduling. Web Bluetooth is not supported by iPhone Safari. No unofficial login/scraping API.

Garmin Personal API is intended only for an individual's own non-commercial data. It is not a multi-user commercial integration and cannot substitute for Starter. A separate local personal experiment may be possible, subject to availability, terms and supported endpoints. Never store the Personal API key in web client code or share it in chat.
- https://developer.garmin.com/gc-developer-program/personal/personal-api/
- https://developer.garmin.com/gc-developer-program/personal/personal-faq/

## Release gates
Approval and actual authorization; real device verification for supported workout types, sets, reps, recorded weight and time; retry-safe deduplication; provenance and consent; explicit unknown values; disconnection and deletion. Garmin-recorded measurements may be incomplete or incorrect. Manual FIT import remains a fallback until official synchronization is implemented and verified.

## FIT import integrity policy
Official FIT documentation: https://developer.garmin.com/fit/file-types/activity/ and https://developer.garmin.com/fit/articles/cookbook/decoding_activity_files.html . FIT may include planned workout steps and actual activity measurements; one is not evidence of the other.

Missing numeric fields remain unknown. Only unique exact reviewed category/subtype pairs resolve canonical identity; compatible mappings and workout-step labels alone are insufficient. Unresolved movements keep a per-file identity and the recorded display label, not a guessed canonical key. Similarity scores are ranking heuristics, not probabilities. Automatic plan linking requires exact working-set coverage, same-day match, and separation from alternate candidates. Extra sets, mismatched metrics, unknown identities and ambiguous candidates remain standalone imports for review. These are conservative product rules, not claims about Garmin's sensor accuracy.

Manual upload identity uses the server-calculated file hash rather than a client-supplied activity ID. A failed duplicate lookup blocks new import. This does not yet guarantee transactional idempotency: concurrent requests and interrupted database writes still need a transactional server-side claim/commit and verification against the actual Supabase schema. Do not enable automatic delivery until these gates and real-device FIT fixtures pass.

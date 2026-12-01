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

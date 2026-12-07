# TNK receipt persistence — isolated DEV review (2026-12-07)

Continuation of f3595934846251430e3d8a4258f92da28471e5cd. These files add a D1-shaped review storage candidate, NOT a deployed callback, payout, migration of a live database, or final settlement engine.

- tnk-receipts.sql: test-only participant mappings and pending receipts; unique (placement, seq_id), original participant attribution and draft policy snapshot. No real user data, credentials, or money movement.
- tnk-receipts.mjs: server-only staging after official signature inspection and an independently trusted ingress check. Both review and ingress checks must be explicitly satisfied. These flags must never be set by an incoming request.
- tnk-receipts.test.mjs: actual local Node v22.16.0 / node:sqlite in-memory test, 42 assertions passed. D1 API is adapted to SQLite for testing; Cloudflare D1 itself has NOT been tested. No real callback was sent.

Run: node guardian-rewards/tnk-integration-review/tnk-receipts.test.mjs

## Next integration gate
1. Obtain approved WEB placement, App ID and server-only App Key, test traffic, exact callback encoding and transaction identifier format. The review candidate intentionally accepts only restricted alphanumeric/underscore/hyphen identifiers; confirm TNK's actual sequence character set.
2. Confirm callback source authentication, independent settlement amount verification, cancellation and reconciliation with TNK. The documented MD5 signature does not bind monetary fields. Never grant a reward on checksum alone.
3. Review tables and access model in the actual private runtime. This schema permits only synthetic participants and cannot serve real users. Do not expose an endpoint or apply it to live D1.
4. Integrate a separate verified, transactional settlement ledger and idempotent credit/reversal path after confirmation of contract, rounding, and attribution policy. Actual advertised user points must be honored. No extra referral tiers. Do not expose personal health information or member contact details to ad networks.
5. Confirm TNK retry/acknowledgment protocol: this review-only module deliberately returns non-200 even for staged records; it is not suitable for live callback routing. Production acknowledgment must follow durable verified processing and provider agreement.

Existing platform, feature flags, production databases and other provider candidates remain unchanged.

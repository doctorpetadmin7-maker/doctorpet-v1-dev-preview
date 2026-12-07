# TNK 모바일 웹 오퍼월 — DEV 연동 검토 (2026-12-07)

Status: vendor responded with public documentation; no approved live placement or credentials verified. Prioritize TNK for the first eligible test, keep all eight provider candidates. This is a Node server reference, not an endpoint, deployment, payment ledger, or live integration.

## Official references
- https://github.com/tnkfactory/web_offerwall_api/blob/main/docs/index.md
- https://github.com/tnkfactory/s2s-api-rwd
- https://cdn1.tnkfactory.com/tnk_product_introduction_iad.pdf

Use hosted WEB offerwall rather than the native S2S inventory path requiring mobile advertising IDs. Optional advertising ID is omitted; confirm available campaigns without it and PC support. Confirm the callback POST content type (this reference assumes URL-encoded form) and currency/point units. Web docs define pay_amt as long; S2S docs define it as double; do not substitute one protocol for the other. Use exact net publisher amount and the advertised user points, never gross advertiser spend. The callback checksum uses MD5 over app key, user token and sequence only; it does not authenticate the money/point fields. Obtain TNK-approved independent reconciliation/verified ingress before accepting monetary values.

## Work / Dot handoff
1. Publisher > Incentive > add WEB placement; obtain app ID and server-only key from approved dashboard; no secrets in this public repo, chat, or browser.
2. Confirm web-only domain eligibility, test device/preview, campaign types, signed/approved commercial terms, settlement/cancellation, point conversion, and whether direct hospital/referrer compensation is permitted. Confirm 50% guardian and adjustable 5–10% source hospital / 5–10% direct referrer. Do not change promised user reward or create downstream referral tiers.
3. Integrate with the actual private server runtime: authenticated member + consent, durable opaque token mapping to member and immutable hospital/referrer attribution, approved launch URL, bounded callback input, source authentication and amount reconciliation; unique (provider, placement, seq_id), transactional idempotent ledger, immutable policy version, exact allocation, reversals, permissions and reporting. Acknowledge HTTP 200 only after successful durable processing or verified identical duplicate; otherwise follow vendor retry protocol. No live endpoint exists here.
4. Test one approved placement end-to-end: launch, completion, authentic callback, re-query, duplicate, tampered amount, different member denied, reversal, source hospital/direct referrer allocation, and settlement reconciliation. Only then enable provider-specific live flag. Health records and contact information never sent to vendor.

Local Node reference test: node guardian-rewards/tnk-integration-review/tnk-web.test.mjs
No real API request or point issuance. Production and existing feature flags unchanged.

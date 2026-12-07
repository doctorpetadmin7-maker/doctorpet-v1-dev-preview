# Guardian reward openmall — DEV only (2026-12-07)

This change reuses the existing guardianReward route and adds an entry on the guardian home. It includes six planned providers and clear unavailable states. No ad SDK, external requests, balance, redemption, or financial transaction is enabled.

## Provider activation checklist
For each provider: signed/approved publisher agreement, web product eligibility, placement ID, official integration and callback specification, permitted reward and redemption policy, settlement basis and reversal conditions. Verify these before writing the vendor-specific adapter. Credentials belong in server-side secrets, never this public preview repo.

## Future shared server interface (not implemented)
Authenticated guardian -> server creates opaque per-provider participant token -> provider-approved offerwall launch -> signed server callback -> verify exact provider payload and unique transaction ID -> immutable/idempotent ledger -> confirmed balance and settlement reconciliation. Do not send health records, names, or phone numbers to ad vendors. Handle reversals, duplicate callbacks, and denied consent before enabling redemption. Admin totals should distinguish pending, confirmed, reversed, paid and redeemed amounts. Set payout ratios only from approved contract terms; 70/30 is illustrative, not configured.

Production changes require deployment review, provider credentials, callback and negative tests, and legal/privacy review. Existing guardian feature flags are retained. Actual point issuance and mall checkout remain off.

Test: node tests/guardian-rewards.test.mjs

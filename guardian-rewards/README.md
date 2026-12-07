# Guardian reward openmall — DEV only (2026-12-07)

This change reuses the existing guardianReward route and adds an entry on the guardian home. It includes eight planned providers and clear unavailable states. No ad SDK, external requests, balance, redemption, or financial transaction is enabled.

## Provider activation checklist
For each provider: signed/approved publisher agreement, web product eligibility, placement ID, official integration and callback specification, permitted reward and redemption policy, settlement basis and reversal conditions. Verify these before writing the vendor-specific adapter. Credentials belong in server-side secrets, never this public preview repo.

## Future shared server interface (not implemented)
Authenticated guardian -> server creates opaque per-provider participant token -> provider-approved offerwall launch -> signed server callback -> verify exact provider payload and unique transaction ID -> immutable/idempotent ledger -> confirmed balance and settlement reconciliation. Do not send health records, names, or phone numbers to ad vendors. Handle reversals, duplicate callbacks, and denied consent before enabling redemption. Admin totals should distinguish pending, confirmed, reversed, paid and redeemed amounts. Set payout ratios only from approved contract terms; 50/50 of publisher settlement is the historical two-party comparison default; actual payout policy is not configured and requires provider conditions to be verified.

Production changes require deployment review, provider credentials, callback and negative tests, and legal/privacy review. Existing guardian feature flags are retained. Actual point issuance and mall checkout remain off.

Test: node tests/guardian-rewards.test.mjs

## DEV revenue simulator
`guardian-rewards/simulator.html` is linked from Admin > Operations in this DEV branch. Inputs are hypothetical, editable and in-memory only; defaults are 1 hospital, 100 guardians, 20% daily participation, 2 completions per participant/day across all providers, 35 KRW net publisher settlement, 50% DoctorPet share, 30 days. Expected share = 21,000 KRW/month. The tool does not authorize, persist or issue real rewards. Node regression command: `node tests/reward-policy.test.mjs`. Existing feature flags and guardian UI stay unchanged.

## Direct referral expansion — DEV only
Eight candidates: Buzzvil, TNK, Adison, Adpopcorn, Pincrux, Appang, GreenP (AdForus), Jeonggam. All unconnected. First approved and verified eligible web provider launches first, not a fixed vendor. Do not duplicate applications. No guaranteed approval date.
New page `guardian-rewards/referral-preview.html` reuses exact sub-won calculation in `shared/reward-referral-preview.mjs`. Simulation defaults guardian 50%, source hospital 10%, direct referrer 10%, remaining DoctorPet; hospital/referrer adjustable 5–10%, not final commercial policy. With no referrer its share stays with DoctorPet. Only direct referrer, no ancestry traversal. Synthetic ledger verifies duplicate and full reversal. Owner/admin links plus informational vet/enterprise links; vet/enterprise eligibility and rates TBD. Old 2-party comparison preserved. No real account or ledger persistence. Run `node tests/reward-referral-ledger-preview.test.mjs`. Production requires provider keys and written terms, server-side signed callback, authenticated immutable attribution, atomic persistent ledger, data access controls, fraud/reversal, tax/legal review. Never put secrets or real member data in this public repo. Production and existing flags unchanged.

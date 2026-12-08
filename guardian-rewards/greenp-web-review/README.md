# GreenP WEB: isolated contract review

This module is unreachable from the live app, never grants points and ships no live HTTP route. Its frontend status model remains disabled; the synthetic test URL uses the reserved .invalid domain. No appcode/real user identity, ad ID, health data, or signature is included. Its reconciler projects an existing canonical receipt and never writes a second ledger.

[Current vendor WEB guide](https://docs.google.com/document/d/17osQLXzNa-KB0AQDyS71xHHM8O8Fe5BwzQa2FEmLX9U/edit?tab=t.0): hosted quiz_offerwall.html link, publisher appcode and opaque app_uid; adid/idfa optional on the first page. The older public iframe guide explicitly requires the tracking app for that implementation; do not infer the current placement needs one or works end-to-end without one until tested.

Unblock in order: contract handled through approved channel → assigned test placement and real Korean mobile web campaign → Android/iOS no-install completion → authenticated callback and idempotent canonical TEST receipt/reconciliation → controlled release decision. Confirm how reward points, publisher cash, and reversals differ. No vendor actions taken here.

Tests: node --test guardian-rewards/greenp-web-review/greenp-web-review.test.mjs

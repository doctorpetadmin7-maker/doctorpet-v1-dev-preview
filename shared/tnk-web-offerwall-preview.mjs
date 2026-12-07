// Isolated DEV harness for TNK mobile WEB offerwall. No HTTP entrypoint, 
// vendor traffic, real identifiers, booking, or persistent credits.
// Guide: https://github.com/tnkfactory/web_offerwall_api/blob/main/docs/index.md
import {createSettlementPreview} from "./reward-settlement-preview.mjs";

export const TNK_LIVE_ENABLED = false;
const fakeApp = /^dev_tnk_app_[a-z0-9]{1,20}$/;
const fakeUser = /^dev_tnk_user_([a-z0-9]{12,40})$/;
const fakeSeq = /^dev_tnk_seq_[a-z0-9]{1,32}$/;

export function buildTnkWebUrlPreview({mode, appId, userId} = {}) {
  if (mode !== "TEST" || !fakeApp.test(appId) || !fakeUser.test(userId)) {
    throw new Error("Synthetic IDs required; TNK live launch disabled");
  }
  // Intentionally unroutable DNS; mirrors the documented parameter names only.
  return "https://tnk-preview.invalid/tnk/offerwall.web.main?md_user_nm="+encodeURIComponent(userId)+"&app_id="+encodeURIComponent(appId);
}

export function createTnkSandbox(reconciledFixtures) {
  const settlement = createSettlementPreview();
  const allowed = new Map();
  for (const {seqId,userId,netWon} of reconciledFixtures) {
    if (!fakeSeq.test(seqId) || !fakeUser.test(userId) || !Number.isSafeInteger(netWon) ||
        netWon <= 0 || allowed.has(seqId)) throw new Error("Invalid or duplicate test fixture");
    allowed.set(seqId,{userId,netWon});
  }
  const parse = (mode,event) => {
    if (mode !== "TEST" || !event || !fakeUser.test(event.md_user_nm)) throw new Error("TNK live settlement disabled");
    const row = allowed.get(event.seq_id);
    // The documented digest does not bind the amount. Never credit an amount
    // solely from the callback. Production must reconcile through an authorized trusted source.
    if (!row || row.userId !== event.md_user_nm || String(row.netWon) !== String(event.pay_amt)) {
      throw new Error("Synthetic callback does not match reconciliation fixture");
    }
    return {mode,provider:"tnk",transactionId:event.seq_id,
      testParticipantId:"test:tnk_"+fakeUser.exec(row.userId)[1],netWon:row.netWon};
  };
  return Object.freeze({
    complete(mode,event) { return settlement.apply({...parse(mode,event),status:"CONFIRMED"}); },
    // Internal test-only reversal: not evidence of a TNK cancellation message.
    reverseFixture(mode,event) { return settlement.apply({...parse(mode,event),status:"REVERSED"}); },
    snapshot: settlement.snapshot
  });
}

// DEV-only protocol adapter. No transport, vendor calls, persistence or balance API.
export const CAMPAIGN = 'Tnk Reward Test (Web)';
const syntheticId = /^dp_[A-Za-z0-9_-]{32}$/;
const diagnostic = new Set(['dp_qa_tnk_dashboard','dp_00000000000000000000']);
export function independentTestPlan(binding) {
  const {environment, providerState, placement, currentPlacement, isolatedStore, isolatedCallback} = binding;
  if (environment !== 'DEV_ONLY' || providerState !== 'TEST' ||
      !placement || !currentPlacement || placement === currentPlacement ||
      isolatedStore !== true || isolatedCallback !== true) return Object.freeze({status:'UNAVAILABLE'});
  return Object.freeze({status:'DEV_PLAN',placement,campaign:CAMPAIGN,points:100});
}
export function createFixtureRunner({plan, participant, verifyFixture}) {
  if (plan?.status !== 'DEV_PLAN' || !syntheticId.test(participant ?? '') || diagnostic.has(participant) ||
      typeof verifyFixture !== 'function') throw new TypeError('Isolated synthetic fixture required');
  let result = null;
  return Object.freeze({
    async receive(fixture) {
      // Trust only the envelope returned by the independent fixture verifier, not raw callback fields.
      const e = await verifyFixture(fixture);
      if (!e || e.placement !== plan.placement || e.participant !== participant ||
          e.campaign !== CAMPAIGN || e.points !== 100 ||
          typeof e.sequence !== 'string' || !/^[\x21-\x7e]{1,50}$/.test(e.sequence)) return 'REJECTED';
      if (result) return result === e.sequence ? 'DUPLICATE' : 'RUN_CONSUMED';
      result = e.sequence;
      return 'FIXTURE_RECORDED';
    },
    diagnostics() { return Object.freeze({fixturePoints:result ? 100 : 0, vendorProven:false, liveCredit:false}); }
  });
}

const states = new Set(['COMPLETE','REVERSAL']);
const token = /^[a-z0-9_-]{1,96}$/i;
const subject = /^gp_[a-f0-9]{32}$/;
const digits = /^(0|[1-9][0-9]{0,14})$/;
const status = Object.freeze({provider:'greenp',enabled:false,state:'PARTNER_APPROVAL_REQUIRED',payoutEnabled:false});
const output = state => Object.freeze({state,payoutEnabled:false});

// No redirect and no browser-visible vendor identifiers, regardless of settings.
export function greenpWebStatus() { return status; }

export function createGreenpWebReview({mode,readCanonicalReceipt}={}) {
  if (mode !== 'isolated-local-review' || typeof readCanonicalReceipt !== 'function') {
    throw new Error('GREENP_LOCAL_REVIEW_REQUIRED');
  }
  return Object.freeze({
    status:greenpWebStatus,
    // Format exercise only. Local aliases are not a vendor credential or a user ID.
    // Use invalid origin so test fixtures cannot issue partner requests.
    buildLaunchFixture({appcode,appUid}={}) {
      if (!/^fixture_[a-z0-9_]{1,40}$/.test(appcode??'') || !subject.test(appUid??'')) return null;
      const url = new URL('https://greenp-fixture.invalid/quiz_offerwall.html');
      url.searchParams.set('appcode',appcode);
      url.searchParams.set('app_uid',appUid);
      return url.href;
    },
    // This is a projection of synthetic fixtures, not a webhook parser or signer.
    // The caller must supply a trusted fixture; no generic request inlet is provided.
    async reconcileFixture(record) {
      if (record?.source!=='synthetic-fixture' || record?.provider!=='greenp' ||
          !/^fixture_[a-z0-9_]{1,40}$/.test(record.placement??'') ||
          !token.test(record.transactionId??'') || !subject.test(record.subject??'') ||
          !states.has(record.outcome) || typeof record.rewardPoints!=='string' || !digits.test(record.rewardPoints)) {
        return output('INVALID_FIXTURE');
      }
      try {
        const key={provider:'greenp',placement:record.placement,transactionId:record.transactionId};
        const existing=await readCanonicalReceipt(key);
        if (existing===null) return output('NOT_RECORDED');
        if (!existing) return output('UNAVAILABLE');
        const matches=existing.provider===key.provider && existing.placement===key.placement &&
          existing.transactionId===key.transactionId && existing.subject===record.subject &&
          existing.outcome===record.outcome && existing.rewardPoints===record.rewardPoints;
        return output(matches?'MATCHED':'CONFLICT');
      } catch {
        return output('UNAVAILABLE');
      }
    },
  });
}

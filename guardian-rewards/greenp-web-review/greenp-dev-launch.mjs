const origin = 'https://api.greenp.kr';
const appcodePattern = /^[a-z0-9_-]{1,128}$/i;
const aliasPattern = /^gp_[a-f0-9]{32}$/;
const labels = /^[a-z0-9_-]{1,128}$/i;
const off = state => ({state,payoutEnabled:false});
const fresh = (expiry, now) => Number.isSafeInteger(expiry) && expiry > now;

export function createGreenpDevLaunch({
  mode, authenticate, authorizeQa, readContractApproval, readOfficialQaApproval,
  resolvePlacement, getOrCreateProviderAlias, now = Date.now,
} = {}) {
  if (mode!=='isolated-greenp-dev' ||
      [authenticate,authorizeQa,readContractApproval,readOfficialQaApproval,
        resolvePlacement,getOrCreateProviderAlias,now].some(x=>typeof x!=='function')) {
    return async()=>off('OFF');
  }
  return async request => {
    // The caller must mount this in an isolated, authenticated DEV server only;
    // no permission or deployment state is taken from request JSON or query.
    try {
      const actor=await authenticate(request);
      if (actor?.active!==true || !labels.test(actor.id??'') || await authorizeQa(actor)!==true) {
        return off('DENIED');
      }
      const placement=await resolvePlacement();
      if (placement?.deploymentApproved!==true || placement?.isolatedCallbackReady!==true ||
          placement.environment!=='isolated-qa' || !labels.test(placement.id??'') ||
          !appcodePattern.test(placement.appcode??'')) return off('PLACEMENT_BLOCKED');
      const key=Object.freeze({provider:'greenp',placementId:placement.id});
      const contract=await readContractApproval(key);
      if (contract?.approved!==true || contract.placementId!==placement.id) return off('CONTRACT_BLOCKED');
      const qa=await readOfficialQaApproval(key);
      if (qa?.providerConfirmed!==true || qa.appFreeMobileWeb!==true ||
          qa.placementId!==placement.id || !fresh(qa.expiresAt,now())) return off('QA_BLOCKED');
      const alias=await getOrCreateProviderAlias({...key,actorId:actor.id});
      if (!aliasPattern.test(alias??'') || !fresh(qa.expiresAt,now())) return off('QA_UNAVAILABLE');
      const url=new URL('/quiz_offerwall.html',origin);
      url.searchParams.set('appcode',placement.appcode);
      url.searchParams.set('app_uid',alias);
      // This does not fetch or auto-redirect. On a separately approved QA server,
      // return through an authenticated no-store handler and use an explicit link.
      return {state:'QA_LINK_READY',url:url.href,payoutEnabled:false};
    } catch {
      return off('QA_UNAVAILABLE');
    }
  };
}

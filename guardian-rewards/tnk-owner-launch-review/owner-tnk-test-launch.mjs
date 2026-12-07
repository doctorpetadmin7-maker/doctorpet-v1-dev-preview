const placementPattern=/^(?:[a-zA-Z0-9_-]{1,32}|[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/i;
const ownerSubjectPattern=/^ow_[a-f0-9]{32}$/;
const scopePattern=/^[a-zA-Z0-9_-]{1,96}$/;

export function createOwnerTnkTestLaunch(deps) {
  const reply=(status,body)=>new Response(JSON.stringify({provider:'tnk',...body}),{
    status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}
  });
  return async function launch({request,roomId}={}) {
    if (request?.method!=='POST') return reply(405,{status:'METHOD_NOT_ALLOWED'});
    if (!scopePattern.test(roomId??'') || typeof deps?.ownerOrigin!=='string' || request.headers.get('origin')!==deps.ownerOrigin ||
        request.headers.get('sec-fetch-site')==='cross-site') return reply(403,{status:'OWNER_REQUIRED'});
    const cfg=deps.testPlacement;
    if (deps.mode!=='dev-owner-tnk-test' || cfg?.ownerApproved!==true || cfg.callbackIsolated!==true ||
        cfg.productionEnabled!==false || cfg.mode!=='TEST' || !placementPattern.test(cfg.appId??'') ||
        !placementPattern.test(cfg.guardianAppId??'') || cfg.appId.toLowerCase()===cfg.guardianAppId.toLowerCase()) {
      return reply(503,{status:'TEST_PLACEMENT_NOT_READY'});
    }
    try {
      const actor=await deps.authenticate(request);
      if (!actor || actor.active!==true || !scopePattern.test(actor.personId??'') || await deps.isAllowedDevActor(actor)!==true)
        return reply(403,{status:'OWNER_REQUIRED'});
      const own=await deps.authorizeOwnRoom({actor,roomId});
      if (!own || own.verified!==true || own.active!==true || own.kind!=='hospital' || own.isOwner!==true ||
          own.roomId!==roomId || own.personId!==actor.personId || !scopePattern.test(own.hospitalId??''))
        return reply(403,{status:'OWNER_REQUIRED'});
      const subject=await deps.getOrCreateOpaqueSubject({placement:cfg.appId,personId:own.personId,hospitalId:own.hospitalId,roomId:own.roomId});
      if (!ownerSubjectPattern.test(subject??'') || [actor.personId,own.hospitalId,own.roomId].includes(subject))
        return reply(503,{status:'TEST_SUBJECT_NOT_READY'});
      const url=new URL('https://api3.tnkfactory.com/tnk/offerwall.web.main');
      url.searchParams.set('app_id',cfg.appId);url.searchParams.set('md_user_nm',subject);
      return reply(200,{status:'OWNER_TEST_LAUNCH',mode:'TEST_ONLY',cashWithdrawalEnabled:false,url:url.href});
    } catch {return reply(503,{status:'TEST_LAUNCH_UNAVAILABLE'});}
  };
}

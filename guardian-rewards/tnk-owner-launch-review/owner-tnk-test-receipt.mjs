const subjectPattern=/^ow_[a-f0-9]{32}$/;
const transactionPattern=/^[A-Za-z0-9_-]{1,128}$/;

export function createTnkOwnerTestReceipt(deps) {
  const response=(status,body)=>new Response(body,{
    status,headers:{'content-type':'text/plain; charset=utf-8','cache-control':'no-store'}
  });
  return async function receive(request) {
    const cfg=deps?.testReceipt;
    if(deps?.mode!=='dev-owner-tnk-test' || cfg?.isolated!==true || cfg.approved!==true ||
      typeof cfg.placement!=='string' || typeof cfg.guardianPlacement!=='string' || !cfg.placement || !cfg.guardianPlacement || cfg.placement.toLowerCase()===cfg.guardianPlacement.toLowerCase() ||
      !transactionPattern.test(cfg.officialCampaign??'') || cfg.expectedPoints!==100 ||
      typeof deps.verifyTnkEnvelope!=='function' || typeof deps.recordTestReceiptOnce!=='function' ||
      typeof deps.findEnrolledOwnerSubject!=='function') return response(503,'NOT_READY');
    try {
      // Adapter must validate the provider signature and dedicated callback route;
      // query fields alone never authorize an event or its expected award.
      const e=await deps.verifyTnkEnvelope(request,{placement:cfg.placement});
      if(e?.verified!==true || e.placement!==cfg.placement || e.campaign!==cfg.officialCampaign ||
        e.production!==false || e.diagnostic!==false || e.points!==cfg.expectedPoints ||
        !subjectPattern.test(e.subject??'') || !transactionPattern.test(e.transactionId??'')) return response(403,'REJECTED');
      const owner=await deps.findEnrolledOwnerSubject({placement:cfg.placement,subject:e.subject});
      if (owner?.active!==true || owner.verified!==true || owner.kind!=='hospital' || owner.isOwner!==true ||
        owner.placement!==cfg.placement || owner.subject!==e.subject || typeof owner.roomId!=='string' || !owner.roomId)
        return response(403,'REJECTED');
      const stored=await deps.recordTestReceiptOnce({
        placement:cfg.placement, transactionId:e.transactionId, campaign:e.campaign,
        ownerRoomId:owner.roomId, subject:e.subject, points:cfg.expectedPoints
      });
      if(stored==='conflict')return response(409,'CONFLICT');
      if(stored!=='inserted' && stored!=='duplicate')return response(503,'NOT_READY');
      return response(200,'OK');
    } catch { return response(503,'NOT_READY'); }
  };
}

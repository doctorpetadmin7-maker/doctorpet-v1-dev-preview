import {quotePointSplit} from '../point-split-review/point-split.mjs';
const roles=new Set(['guardian','hospital','vet','enterprise']);
const id=x=>typeof x==='string'&&/^[a-z0-9_:-]{1,128}$/i.test(x);
const validScope=s=>s?.active===true&&s.verified===true&&roles.has(s.role)&&[s.actorId,s.roomId].every(id)&&(s.role!=='hospital'||s.isOwner===true);
const same=(a,b)=>a?.role===b?.role&&a?.actorId===b?.actorId&&a?.roomId===b?.roomId;
const safePoints=x=>(typeof x==='bigint'&&x>=0n)||(typeof x==='number'&&Number.isSafeInteger(x)&&x>=0);
const points=x=>{if(!safePoints(x))throw Error('INVALID_POINTS');return BigInt(x);};
const key=(...fields)=>JSON.stringify(fields);
const reject=(status=403)=>Object.freeze({status,headers:{'cache-control':'private, no-store'},body:{state:'unavailable'}});
const snapshotScope=s=>Object.freeze({actorId:s.actorId,roomId:s.roomId,role:s.role});
const eq=(a,b)=>a.planId===b.planId&&a.provider===b.provider&&a.placement===b.placement&&a.transactionId===b.transactionId&&a.promisedPoints===b.promisedPoints&&same(a.scope,b.scope);

export function createAccountingReview({mode,enabled=false,authenticate,authorizeOwnRoom,authorizeAccounting,verifyCompletion,resolveAwardPolicy,storage=null}={}){
  if(mode!=='isolated-dev' || [authenticate,authorizeOwnRoom,authorizeAccounting,verifyCompletion,resolveAwardPolicy].some(a=>typeof a!=='function'))throw Error('ISOLATED_DEV_ONLY');
  if(storage!==null&&['getPlan','reservePlan','record','snapshot'].some(name=>typeof storage[name]!=='function'))throw Error('INVALID_REVIEW_STORE');
  const plans=new Map(),staged=new Map(),referrals=new Map();
  const store=storage??{
    getPlan:id=>plans.get(id),
    reservePlan(plan){if(plans.has(plan.id))return false;plans.set(plan.id,plan);return true;},
    record(row,referral){
      const dedup=key(row.provider,row.placement,row.transactionId);
      const prior=staged.get(dedup);
      if(prior)return eq(prior,row)?'DUPLICATE':'CONFLICT';
      if([...staged.values()].some(x=>x.planId===row.planId))return 'CONFLICT';
      staged.set(dedup,row);if(referral)referrals.set(dedup,referral);return 'DEV_RECORDED';
    },
    snapshot:()=>({rows:[...staged.values()],referrals:[...referrals.values()]})
  };
  async function own(request,roomId){
    if(!id(roomId))return null;
    const actor=await authenticate(request);
    if(actor?.active!==true||!id(actor.actorId))return null;
    const scope=await authorizeOwnRoom({actor,roomId});
    return validScope(scope)&&scope.actorId===actor.actorId&&scope.roomId===roomId?scope:null;
  }
  async function prepare({request,roomId,offerId}){
    if(!enabled)return {state:'OFF'};
    const ownScope=await own(request,roomId);
    if(!ownScope||!id(offerId))return {state:'DENIED'};
    // Server-resolved provider promise, hospital mapping and optional direct referral;
    // no rate, balance, role, participant or destination accepted from the browser.
    const p=await resolveAwardPolicy({scope:snapshotScope(ownScope),offerId});
    if(![p?.id,p?.provider,p?.placement].every(id)||p.approved!==true||store.getPlan(p.id))return {state:'NOT_READY'};
    const expected=points(p.visiblePoints);
    let guardian=null,hospital=null,referral=null;
    const linkedHospitalRoomId=ownScope.role==='guardian'&&p.hospitalVerified===true&&id(p.hospitalRoomId)?p.hospitalRoomId:null;
    if(ownScope.role==='guardian'&&p.splitEnabled===true){
      if(!linkedHospitalRoomId)return {state:'NOT_READY'};
      const q=quotePointSplit({guardianIntendedPool:p.grossGuardianPoints,hospitalBasisPoints:p.hospitalBps,
        guardianPlannedPoints:p.plannedGuardianPoints,tnkVisiblePoints:expected});
      if(!q.ready)return {state:q.status};
      guardian=q.guardianPoints;
      hospital=Object.freeze({roomId:p.hospitalRoomId,points:q.hospitalPoints});
    }
    const f=p.directReferral;
    if(f?.enabled===true){
      // A separately earmarked and verified point budget; never debit the guardian pool.
      if(f.approved!==true||f.directVerified!==true||f.tier!==1||!id(f.fromHospitalRoomId)||
        !id(f.referrerRoomId)||f.referrerRoomId===f.fromHospitalRoomId||
        ![ownScope.role==='hospital'?ownScope.roomId:null,hospital?.roomId??null].includes(f.fromHospitalRoomId)||
        f.basis!=='separate-approved-point-budget'||!Number.isInteger(f.bps)||f.bps<0||f.bps>10000||
        !safePoints(f.basisPointsAmount)) return {state:'REFERRAL_NOT_READY'};
      referral=Object.freeze({roomId:f.referrerRoomId,points:points(f.basisPointsAmount)*BigInt(f.bps)/10000n});
    }
    const plan=Object.freeze({id:p.id,scope:snapshotScope(ownScope),provider:p.provider,placement:p.placement,expected,guardian,hospital,referral,linkedHospitalRoomId});
    if(!store.reservePlan(plan))return {state:'NOT_READY'};
    return {state:'DEV_PREPARED',planId:plan.id,promisedPoints:String(expected)};
  }
  async function receive(input){
    if(!enabled)return 'OFF';
    const e=await verifyCompletion(input);
    if(e?.state!=='COMPLETED'||e.authoritative!==true||e.diagnostic!==false||e.namespace!=='isolated-dev'||
       ![e.provider,e.placement,e.transactionId,e.planId].every(id)||!safePoints(e.promisedPoints)||!validScope(e.scope))return 'REJECTED';
    const plan=store.getPlan(e.planId);
    if(!plan||plan.provider!==e.provider||plan.placement!==e.placement||!same(plan.scope,e.scope)||points(e.promisedPoints)!==plan.expected)return 'REJECTED';
    const row=Object.freeze({planId:plan.id,provider:plan.provider,placement:plan.placement,transactionId:e.transactionId,
      promisedPoints:plan.expected,scope:plan.scope,guardian:plan.guardian,hospital:plan.hospital,linkedHospitalRoomId:plan.linkedHospitalRoomId});
    return store.record(row,plan.referral,eq);
  }
  async function status({request,roomId,method='GET'}){
    if(method!=='GET')return reject(405);
    try{
      const scope=await own(request,roomId);
      if(!scope)return reject();
      const includeFinancial=scope.role==='hospital'&&await authorizeAccounting({scope:snapshotScope(scope)})===true;
      const {rows,referrals:referralRows}=store.snapshot({scope:snapshotScope(scope),includeFinancial});
      const ownRows=rows.filter(r=>same(r.scope,scope));
      const view={state:enabled?'DEV_ONLY':'OFF',role:scope.role,completions:ownRows.length,
        payoutEnabled:false};
      if(scope.role==='guardian')view.guardianPoints=ownRows.reduce((n,r)=>n+(r.guardian??0n),0n).toString();
      if(scope.role==='hospital')view.ownerDirectCompletions=view.completions;
      if(includeFinancial){
        view.linkedGuardianCompletions=rows.filter(r=>r.linkedHospitalRoomId===scope.roomId).length;
        view.hospitalPoints=rows.filter(r=>r.hospital?.roomId===scope.roomId).reduce((n,r)=>n+r.hospital.points,0n).toString();
        view.directReferralPoints=referralRows.filter(r=>r.roomId===scope.roomId).reduce((n,r)=>n+r.points,0n).toString();
      }
      return {status:200,headers:{'cache-control':'private, no-store'},body:Object.freeze(view)};
    }catch{return reject(503);}
  }
  return Object.freeze({prepare,receive,status,payoutEnabled:false});
}

import {createAccountingReview} from '../completion-accounting-review/accounting.mjs';

const ROLES = new Set(['hospital','vet','enterprise','guardian']);
const id = x => typeof x === 'string' && /^[a-z0-9_:-]{1,128}$/i.test(x);
const noStore = {'cache-control':'private, no-store','content-type':'application/json'};
const response = (status,body) => ({status,headers:noStore,body});

// The existing isolated owner TEST writer owns these rows. They are not live
// completions: a diagnostic can also create a receipt in this schema.
export function createOwnerTrialStatusReader({mode,db,ownerPlacement,guardianPlacement,officialCampaign,verifiedIsolation}={}) {
 if(mode!=='isolated-dev'||verifiedIsolation!==true||!id(ownerPlacement)||!id(guardianPlacement)||
    ownerPlacement.toLowerCase()===guardianPlacement.toLowerCase()||
    typeof officialCampaign!=='string'||!/^[1-9][0-9]{0,18}$/.test(officialCampaign)||
    typeof db?.prepare!=='function') throw Error('OWNER_TRIAL_NOT_CONNECTED');
 return async ({actorId,roomId,hospitalId,role})=>{
  if(role!=='hospital'||![actorId,roomId,hospitalId].every(id))return null;
  const row=await db.prepare(`SELECT COUNT(*) AS completion_count, COALESCE(SUM(r.points),0) AS trial_points
    FROM owner_tnk_test_receipt r JOIN owner_tnk_test_subject s
     ON s.placement=r.placement AND s.subject=r.subject AND s.room_id=r.owner_room_id
    WHERE r.placement=? AND r.campaign=? AND r.points=100
      AND s.person_id=? AND s.hospital_id=? AND s.room_id=?`)
   .bind(ownerPlacement,officialCampaign,actorId,hospitalId,roomId).first();
  if(!Number.isSafeInteger(row?.completion_count)||row.completion_count<0||
     !Number.isSafeInteger(row?.trial_points)||row.trial_points!==row.completion_count*100)throw Error('TRIAL_READ_UNAVAILABLE');
  return {receiptCount:row.completion_count,trialPoints:row.trial_points,isLiveCompletion:false};
 };
}

// A DEV-only server entry; request body, role, IDs and rates are never taken
// from query parameters except the requested room, which is reauthorized.
export function createOwnRoomRecordedStatus({mode,authenticate,isAllowedDevActor,authorizeOwnRoom,authorizeAccounting,
  readConfirmedRowsByRole={},readOwnerTrial=null}={}) {
 if(mode!=='isolated-dev'||[authenticate,isAllowedDevActor,authorizeOwnRoom,authorizeAccounting].some(fn=>typeof fn!=='function'))
  throw Error('ISOLATED_DEV_ONLY');
 const readers=new Map([...ROLES].filter(role=>Object.hasOwn(readConfirmedRowsByRole,role)).map(role=>{
  const read=readConfirmedRowsByRole[role];
  if(typeof read!=='function')throw Error('INVALID_CONFIRMED_READER');
  return [role,read];
 }));
 return async ({method,request,roomId}={})=>{
  if(method!=='GET')return response(405,{state:'method-not-allowed'});
  if(!id(roomId))return response(400,{state:'invalid-room'});
  try{
   const actor=await authenticate(request);
   if(actor?.active!==true||!id(actor.personId))return response(401,{state:'sign-in-required'});
   if(await isAllowedDevActor({personId:actor.personId})!==true)return response(403,{state:'room-not-authorized'});
   const own=await authorizeOwnRoom({personId:actor.personId,roomId});
   if(own?.personId!==actor.personId||own.roomId!==roomId||own.active!==true||own.verified!==true||
     !ROLES.has(own.kind)||(own.kind==='hospital'&&own.isOwner!==true))return response(403,{state:'room-not-authorized'});
   const scope=Object.freeze({actorId:actor.personId,roomId,role:own.kind});
   const authority=own.kind==='hospital'&&await authorizeAccounting({scope})===true;
   const ownTrial=own.kind==='hospital'&&readOwnerTrial?await readOwnerTrial({...scope,hospitalId:own.hospitalId}):null;
   const read=readers.get(own.kind);
   const base={kind:own.kind,participationEnabled:false,payoutEnabled:false,ownerTrial:ownTrial};
   if(!read)return response(200,{...base,state:'not-connected'});
   // The trusted reader must only read its connected, evidence-confirmed placement.
   // Null means unconnected, as distinct from a confirmed empty snapshot.
   const snapshot=await read({scope,includeFinancial:authority});
   if(snapshot===null)return response(200,{...base,state:'not-connected'});
   if(!Array.isArray(snapshot?.rows)||!Array.isArray(snapshot?.referrals))throw Error('INVALID_CONFIRMED_SNAPSHOT');
   // Reuse existing scope and distribution semantics with no writable store.
   // No prepare/receive functions leave this closure.
   const disabled=()=>{throw Error('NO_WRITES');};
   const status=createAccountingReview({mode:'isolated-dev',enabled:true,
      authenticate:()=>({...actor,actorId:actor.personId}),
      authorizeOwnRoom:()=>({...scope,active:true,verified:true,isOwner:own.isOwner}),
      authorizeAccounting:()=>authority,verifyCompletion:disabled,resolveAwardPolicy:disabled,
      storage:{getPlan:disabled,reservePlan:disabled,record:disabled,
       snapshot:()=>snapshot}}).status;
   const existing=await status({request,roomId,method});
   if(existing.status!==200) return response(existing.status,{state:'unavailable'});
   return response(200,{...existing.body,...base,state:'available'});
  }catch{return response(503,{state:'unavailable'});}
 };
}

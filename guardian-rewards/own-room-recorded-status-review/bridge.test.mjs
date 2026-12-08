import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createOwnRoomRecordedStatus,createOwnerTrialStatusReader} from './bridge.mjs';

const s=(actorId,roomId,role,extra={})=>({actorId,roomId,role,...extra});
const memberships={
 h:s('h','hospital1','hospital',{hospitalId:'clinic1',isOwner:true}),
 wrong:s('wrong','hospital1','hospital',{hospitalId:'clinic2',isOwner:true}),
 v:s('v','vet1','vet'), e:s('e','enterprise1','enterprise'), g:s('g','guardian1','guardian')
};
const deps={
 mode:'isolated-dev',authenticate:async req=>req?.id?{personId:req.id,active:true}:null,
 isAllowedDevActor:async ({personId})=>Object.hasOwn(memberships,personId),
 authorizeOwnRoom:async ({personId,roomId})=>{
   const x=memberships[personId];
   return x?.roomId===roomId?{...x,personId,kind:x.role,active:true,verified:true}:null;
 },authorizeAccounting:async ({scope})=>scope.actorId==='h'
};
const get=(id,roomId)=>({method:'GET',roomId,request:{id,role:'admin',hospitalId:'clinic2'}});
const row=(scope,extra={})=>({scope,...extra});
test('DEV entry fails closed, ignores input role and never reads on denied scopes',async()=>{
 let calls=0;
 const f=createOwnRoomRecordedStatus({...deps,readOwnerTrial:async()=>{calls++;return null}});
 assert.throws(()=>createOwnRoomRecordedStatus({...deps,mode:'live'}));
 assert.equal((await f(get('h','someone-elses-room'))).status,403);
 assert.equal((await f(get(undefined,'hospital1'))).status,401);
 assert.equal((await f({...get('h','hospital1'),method:'POST'})).status,405);
 assert.equal(calls,0);
 for(const [actor,room] of [['v','vet1'],['e','enterprise1'],['g','guardian1']]){
  const r=await f(get(actor,room));
  assert.equal(r.body.state,'not-connected');
  assert.equal(Object.hasOwn(r.body,'completions'),false);
  assert.equal(r.body.participationEnabled,false);
  assert.equal(r.headers['cache-control'],'private, no-store');
 }
});
test('trusted read snapshot uses real accounting projection and separates 1 owner, 2 linked guardians',async()=>{
 const projected={rows:[row(s('h','hospital1','hospital')),
   row(s('g','guardian1','guardian'),{guardian:90n,linkedHospitalRoomId:'hospital1',hospital:{roomId:'hospital1',points:10n}}),
   row(s('g2','guardian2','guardian'),{linkedHospitalRoomId:'hospital1'}),
   row(s('g3','guardian3','guardian'),{linkedHospitalRoomId:'hospital2',hospital:{roomId:'hospital2',points:99n}}),
   row(s('other','hospital1','hospital')),row(s('v','vet1','vet')),row(s('e','enterprise1','enterprise'))],referrals:[]};
 const f=createOwnRoomRecordedStatus({...deps,readConfirmedRowsByRole:Object.fromEntries(
   ['hospital','vet','enterprise','guardian'].map(key=>[key,async()=>projected]))});
 const h=(await f(get('h','hospital1'))).body;
 assert.equal(h.completions,1); assert.equal(h.ownerDirectCompletions,1); assert.equal(h.linkedGuardianCompletions,2);
 assert.equal(h.hospitalPoints,'10'); assert.equal(h.directReferralPoints,'0');
 const wrong=(await f(get('wrong','hospital1'))).body;
 assert.equal(wrong.completions,0); assert.equal(Object.hasOwn(wrong,'linkedGuardianCompletions'),false);
 const g=(await f(get('g','guardian1'))).body; assert.equal(g.guardianPoints,'90');assert.equal(g.completions,1);
 for(const [actor,room] of [['v','vet1'],['e','enterprise1']]){
  const r=(await f(get(actor,room))).body;assert.equal(r.completions,1);
  for(const key of ['guardianPoints','hospitalPoints','linkedGuardianCompletions','directReferralPoints'])
   assert.equal(Object.hasOwn(r,key),false);
 }
 assert.equal((await f(get('h','hospital1'))).body.hospitalPoints,'10');
});
test('existing owner D1 writer duplicate/requery remains a TEST receipt, never a verified ad completion',
 {skip:!process.env.OWNER_TNK_LEDGER_MODULE||!process.env.OWNER_TNK_TEST_MIGRATION},async t=>{
 const {createOwnerTnkD1Ledger}=await import(process.env.OWNER_TNK_LEDGER_MODULE);
 const sql=new DatabaseSync(':memory:');t.after(()=>sql.close());sql.exec(process.env.OWNER_TNK_TEST_MIGRATION);
 const db={prepare(q){return {bind(...params){const stmt=sql.prepare(q);return {
  first(){return stmt.get(...params)??null},
  run(){return /^SELECT/.test(q)?{results:stmt.all(...params)}:{meta:stmt.run(...params)};}
 };}};},batch(stmts){sql.exec('BEGIN');try{const out=stmts.map(x=>x.run());sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;}}};
 const options={db,ownerPlacement:'owner-dev',guardianPlacement:'guardian-dev',officialCampaign:'12345',verifiedIsolation:true};
 const writer=createOwnerTnkD1Ledger({...options,mode:'dev-owner-tnk-test',reauthorizeOwner:async()=>true});
 const subject=await writer.getOrCreateOpaqueSubject({placement:options.ownerPlacement,personId:'h',hospitalId:'clinic1',roomId:'hospital1'});
 const receipt={placement:options.ownerPlacement,subject,transactionId:'tx1',campaign:options.officialCampaign,ownerRoomId:'hospital1',points:100};
 assert.equal(await writer.recordTestReceiptOnce(receipt),'inserted');
 assert.equal(await writer.recordTestReceiptOnce(receipt),'duplicate');
 const readOwnerTrial=createOwnerTrialStatusReader({...options,mode:'isolated-dev'});
 assert.throws(()=>createOwnerTrialStatusReader({...options,mode:'isolated-dev',officialCampaign:null}));
 const f=createOwnRoomRecordedStatus({...deps,readOwnerTrial});
 const received=(await f(get('h','hospital1'))).body;
 assert.equal(received.state,'not-connected');assert.equal(Object.hasOwn(received,'completions'),false);
 assert.deepEqual(received.ownerTrial,{receiptCount:1,trialPoints:100,isLiveCompletion:false});
 assert.equal((await f(get('wrong','hospital1'))).body.ownerTrial.receiptCount,0);
 assert.deepEqual((await createOwnRoomRecordedStatus({...deps,readOwnerTrial})(get('h','hospital1'))).body,received);
});
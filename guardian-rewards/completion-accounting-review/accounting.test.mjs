import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAccountingReview} from './accounting.mjs';
const g={actorId:'g',roomId:'guardian-room',role:'guardian',active:true,verified:true};
const another={...g,actorId:'g2'};
const h={actorId:'h',roomId:'hospital-room',role:'hospital',active:true,verified:true,isOwner:true};
const ref={...h,actorId:'ref',roomId:'ref-room'};
const base={id:'first',provider:'tnk',placement:'p1',approved:true,visiblePoints:90000,splitEnabled:true,
  hospitalRoomId:h.roomId,hospitalVerified:true,grossGuardianPoints:100000,hospitalBps:1000,plannedGuardianPoints:90000};
const award=(override={})=>({state:'COMPLETED',authoritative:true,diagnostic:false,namespace:'isolated-dev',provider:'tnk',
  placement:'p1',transactionId:'tx1',planId:'first',scope:g,promisedPoints:90000,...override});
const entry=(request=g)=>({request,roomId:request.roomId,offerId:'offer'});
const model=(options={})=>createAccountingReview({mode:'isolated-dev',enabled:true,
  authenticate:async request=>request,authorizeOwnRoom:async({actor,roomId})=>actor.roomId===roomId?actor:null,
  authorizeAccounting:async({scope})=>scope.actorId==='h'||scope.actorId==='ref',
  verifyCompletion:async x=>x?.verifiedFixture===true?x.event:null,resolveAwardPolicy:async()=>base,...options});
const done=(s,e)=>s.receive({verifiedFixture:true,event:e});
const referral={enabled:true,approved:true,directVerified:true,tier:1,fromHospitalRoomId:h.roomId,referrerRoomId:ref.roomId,
  basis:'separate-approved-point-budget',basisPointsAmount:500,bps:1000};
test('default OFF and not mountable in production',async()=>{
  const s=model({enabled:undefined});
  assert.equal((await s.prepare(entry())).state,'OFF');assert.equal(await done(s,award()),'OFF');
  assert.equal((await s.status(entry())).body.state,'OFF');
  assert.throws(()=>model({mode:'live'}),/ISOLATED/);
});
test('dedup by provider/placement and transaction, conflict cannot change recorded scope or credit',async()=>{
  let p=base;const s=model({resolveAwardPolicy:async()=>p});await s.prepare(entry());
  const result=await Promise.all([done(s,award()),done(s,award())]);assert.deepEqual(result,['DEV_RECORDED','DUPLICATE']);
  p={...base,id:'second'};await s.prepare(entry(another));assert.equal(await done(s,award({scope:another,planId:'second'})),'CONFLICT');
  p={...p,id:'third',provider:'appang',placement:'p2'};await s.prepare(entry());assert.equal(await done(s,award({provider:'appang',placement:'p2',planId:'third'})),'DEV_RECORDED');
  assert.equal((await s.status(entry())).body.completions,2);assert.equal((await s.status(entry(another))).body.completions,0);
});
test('server-only pre-participation split; same receipt amount and provider promise required',async()=>{
  let p={...base,visiblePoints:100000};const s=model({resolveAwardPolicy:async()=>p});
  assert.equal((await s.prepare(entry())).state,'TNK_PROMISE_MISMATCH');
  p=base;assert.equal((await s.prepare(entry())).promisedPoints,'90000');
  for(const e of [{promisedPoints:100000},{diagnostic:true},{state:'RECEIVED'},{authoritative:false},{namespace:'live'}])
    assert.equal(await done(s,award(e)),'REJECTED');
  assert.equal(await s.receive(award()),'REJECTED');
  assert.equal(await done(s,award()),'DEV_RECORDED');
  p={...base,hospitalBps:500,new:false};
  assert.equal((await s.status(entry())).body.guardianPoints,'90000');
  assert.equal((await s.status(entry(h))).body.hospitalPoints,'10000');
});
test('referral only first tier, separately budgeted, no assumed rate or basis, no double debit',async()=>{
  for(const override of [{tier:2},{bps:undefined},{basis:undefined},{referrerRoomId:h.roomId},{directVerified:false}]){
    const bad=model({resolveAwardPolicy:async()=>({...base,directReferral:{...referral,...override}})});
    assert.equal((await bad.prepare(entry())).state,'REFERRAL_NOT_READY');
  }
  const s=model({resolveAwardPolicy:async()=>({...base,directReferral:referral})});
  await s.prepare(entry());await done(s,award());await done(s,award());
  assert.equal((await s.status(entry())).body.guardianPoints,'90000');
  assert.equal((await s.status(entry(h))).body.hospitalPoints,'10000');
  assert.equal((await s.status(entry(ref))).body.directReferralPoints,'50');
});
test('own-room frontend contract: role and actor verified, accounting access separate, response reveals no IDs',async()=>{
  const s=model();await s.prepare(entry());await done(s,award());
  const denied=await s.status({request:g,roomId:h.roomId});assert.equal(denied.status,403);
  const noOwner=await s.status(entry({...h,isOwner:false}));assert.equal(noOwner.status,403);
  const peer=await s.status(entry({...h,actorId:'not-approved'}));assert.equal(peer.status,200);
  assert.equal(Object.hasOwn(peer.body,'hospitalPoints'),false);
  const view=await s.status(entry());assert.equal(view.headers['cache-control'],'private, no-store');
  assert.equal(JSON.stringify(view).includes('tx1'),false);assert.equal(view.body.payoutEnabled,false);
});

test('hospital direct and verified linked guardian counts differ and stay isolated across clinics',async()=>{
  const h2={...h,actorId:'other-owner',roomId:'other-clinic'};
  const g2={...g,actorId:'other-guardian',roomId:'other-guardian-room'};
  const plans=new Map([
    [h.actorId,{...base,id:'owner-plan',visiblePoints:100}],
    [g.actorId,base],
    [another.actorId,{...base,id:'linked-no-split',splitEnabled:false,visiblePoints:200}],
    [g2.actorId,{...base,id:'other-plan',hospitalRoomId:h2.roomId}],
  ]);
  const s=model({authorizeAccounting:async()=>true,resolveAwardPolicy:async({scope})=>plans.get(scope.actorId)});
  for(const [a,transactionId] of [[h,'direct'],[g,'linked'],[another,'linked-no-split'],[g2,'other']]){
    await s.prepare(entry(a)); const plan=plans.get(a.actorId);
    assert.equal(await done(s,award({scope:a,transactionId,planId:plan.id,promisedPoints:plan.visiblePoints})),'DEV_RECORDED');
  }
  assert.deepEqual((await s.status(entry(h))).body,{state:'DEV_ONLY',role:'hospital',completions:1,
    payoutEnabled:false,ownerDirectCompletions:1,linkedGuardianCompletions:2,hospitalPoints:'10000',directReferralPoints:'0'});
  const other=(await s.status(entry(h2))).body;
  assert.equal(other.ownerDirectCompletions,0);
  assert.equal(other.linkedGuardianCompletions,1);
  assert.equal(other.hospitalPoints,'10000');
  assert.equal((await s.status({...entry(h2),roomId:h.roomId})).status,403);
});
test('vet and enterprise get their own completion count only, no allocations',async()=>{
  const s=model({authorizeAccounting:async()=>true,resolveAwardPolicy:async({scope})=>({...base,id:scope.role,visiblePoints:100})});
  for(const role of ['vet','enterprise']){
    const actor={...g,actorId:role,role,roomId:role+'-room'};
    await s.prepare(entry(actor));
    assert.equal(await done(s,award({planId:role,scope:actor,transactionId:role+'-tx',promisedPoints:100})),'DEV_RECORDED');
    assert.deepEqual((await s.status(entry(actor))).body,{state:'DEV_ONLY',role,completions:1,payoutEnabled:false});
  }
});

test('SQLite fixture keeps confirmed completions, split and direct referral across reopen',async t=>{
  const {openSqliteAccountingReviewStore}=await import('./sqlite-review-store.mjs');
  const {mkdtempSync,rmSync}=await import('node:fs');
  const {join}=await import('node:path');
  const {tmpdir}=await import('node:os');
  const directory=mkdtempSync(join(tmpdir(),'dp-completion-qatest-'));
  t.after(()=>rmSync(directory,{recursive:true,force:true}));
  const filename=join(directory,'ledger.qa.sqlite');
  assert.throws(()=>openSqliteAccountingReviewStore({mode:'live',filename}),/ISOLATED/);
  let store=openSqliteAccountingReviewStore({mode:'isolated-dev',filename});
  let s=model({storage:store,resolveAwardPolicy:async()=>({...base,directReferral:referral})});
  await s.prepare(entry());
  store.close();
  store=openSqliteAccountingReviewStore({mode:'isolated-dev',filename});
  s=model({storage:store});
  const peerStore=openSqliteAccountingReviewStore({mode:'isolated-dev',filename});
  try{
    const peer=model({storage:peerStore});
    assert.deepEqual(await Promise.all([done(s,award()),done(peer,award())]),['DEV_RECORDED','DUPLICATE']);
  }finally{peerStore.close();store.close();}
  store=openSqliteAccountingReviewStore({mode:'isolated-dev',filename});
  try{
    s=model({storage:store});
    assert.equal(await done(s,award()),'DUPLICATE');
    assert.equal(await done(s,award({transactionId:'replacement'})),'CONFLICT');
    assert.equal((await s.status(entry())).body.guardianPoints,'90000');
    assert.equal((await s.status(entry(h))).body.linkedGuardianCompletions,1);
    assert.equal((await s.status(entry(ref))).body.directReferralPoints,'50');
    assert.equal((await s.status({...entry(h),roomId:ref.roomId})).status,403);
    assert.equal((await s.status(entry(another))).body.completions,0);
  }finally{store.close();}
});

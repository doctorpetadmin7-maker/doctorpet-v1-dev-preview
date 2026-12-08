import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createOwnerTestCallbackDiagnostics,inspectOwnerTestForm} from './diagnostics.mjs';
const payload={md_user_nm:'ow_'+'a'.repeat(32),seq_id:'SYNTH_TEST',md_chk:'a'.repeat(32),pay_pnt:'100',
 app_id:'7',pay_dt:'1790000000000',pay_amt:'1.000',app_nm:'Fixture',actn_id:'4'};
const req=(p=payload)=>new Request('https://example.test/callback',{method:'POST',body:new URLSearchParams(p)});
test('known review parser distinguishes alias, integer-shaped field and action without echo',async()=>{
 assert.deepEqual(await inspectOwnerTestForm(req()),{ok:true,stage:'FORM_ACCEPTED'});
 assert.deepEqual(await inspectOwnerTestForm(req({...payload,md_user_nm:'unbound-smoke'})),{ok:false,stage:'SUBJECT_FORMAT'});
 assert.deepEqual(await inspectOwnerTestForm(req({...payload,pay_pnt:'100.5'})),{ok:false,stage:'AWARD_FIELDS'});
 const {actn_id,...noAction}=payload;
 assert.deepEqual(await inspectOwnerTestForm(req(noAction)),{ok:false,stage:'ACTION_FIELD'});
 const duplicated=new URLSearchParams(payload);duplicated.append('md_chk','b'.repeat(32));
 assert.equal((await inspectOwnerTestForm(req(duplicated))).stage,'ENVELOPE_FIELDS');
});
test('delegated receiver sees original request; errors never promoted; stage only',async()=>{
 const observed=[];
 const existing=async r=>{const b=await r.formData();return new Response('REJECTED',{status:b.get('md_user_nm')==='smoke'?400:403});};
 assert.throws(()=>createOwnerTestCallbackDiagnostics({mode:'live',isolated:true,receiveExisting:existing,recordStage:()=>{}}));
 const f=createOwnerTestCallbackDiagnostics({mode:'dev-owner-tnk-test',isolated:true,receiveExisting:existing,recordStage:s=>observed.push(s)});
 assert.equal(await (await f(req({...payload,md_user_nm:'smoke'}))).text(),'REJECTED');
 assert.equal((await f(req())).status,403);
 assert.deepEqual(observed,[{stage:'SHAPE_SUBJECT_FORMAT',status:400},{stage:'CANONICAL_403',status:403}]);
 assert.doesNotMatch(JSON.stringify(observed),/smoke|SYNTH_TEST|http/);
});
test('oversize and logger failure do not change existing response',async()=>{
 const f=createOwnerTestCallbackDiagnostics({mode:'dev-owner-tnk-test',isolated:true,
  receiveExisting:async r=>{await r.text();return new Response('OLD',{status:400});},recordStage:()=>{throw Error('offline')}});
 const input=req({...payload,app_nm:'a'.repeat(5000)});
 const r=await f(input);assert.equal(r.status,400);assert.equal(await r.text(),'OLD');
});

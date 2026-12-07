import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTnkOwnerTestReceipt} from './owner-tnk-test-receipt.mjs';
const subject='ow_'+'a'.repeat(32);
const cfg={isolated:true,approved:true,placement:'owner-test',guardianPlacement:'guardian-test',officialCampaign:'official-test',expectedPoints:100};
const event={verified:true,placement:cfg.placement,campaign:cfg.officialCampaign,production:false,diagnostic:false,points:100,subject,transactionId:'event-1'};
const own={verified:true,active:true,kind:'hospital',isOwner:true,placement:cfg.placement,subject,roomId:'hospital-room-1'};
function harness(adapters={}){
 let calls=0; const rows=new Map();
 const fn=createTnkOwnerTestReceipt({mode:'dev-owner-tnk-test',testReceipt:cfg,verifyTnkEnvelope:async()=>event,
    findEnrolledOwnerSubject:async()=>own,recordTestReceiptOnce:async e=>{calls++;const key=e.placement+':'+e.transactionId;if(rows.has(key))return 'duplicate';rows.set(key,e);return 'inserted';},...adapters});
 return {fn,rows,calls:()=>calls};
}
test('same authenticated official test receipt is recorded once',async()=>{const h=harness();for(let n=0;n<2;n++){const r=await h.fn({});assert.equal(r.status,200);assert.equal(await r.text(),'OK');}
 assert.equal(h.rows.size,1); assert.equal([...h.rows.values()][0].points,100);});
for(const [name,deps,status] of [
 ['wrong point amount',{verifyTnkEnvelope:async()=>({...event,points:101})},403],
 ['bad signature',{verifyTnkEnvelope:async()=>({...event,verified:false})},403],
 ['wrong campaign',{verifyTnkEnvelope:async()=>({...event,campaign:'different'})},403],
 ['diagnostic signal',{verifyTnkEnvelope:async()=>({...event,diagnostic:true})},403],
 ['real campaign',{verifyTnkEnvelope:async()=>({...event,production:true})},403],
 ['non-owner subject',{findEnrolledOwnerSubject:async()=>({...own,isOwner:false})},403],
 ['guardian placement shared',{testReceipt:{...cfg,placement:'GUARDIAN-TEST'}},503],
 ['test store failure',{recordTestReceiptOnce:async()=>null},503],
 ['transaction conflict',{recordTestReceiptOnce:async()=>'conflict'},409],
]){
 test(name,async()=>{const h=harness(deps);assert.equal((await h.fn({})).status,status);assert.equal(h.rows.size,0);});
}
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGreenpDevLaunch} from './greenp-dev-launch.mjs';
function fixture(overrides={}){
 const placement={id:'test-placement',appcode:'synthetic_code',environment:'isolated-qa',deploymentApproved:true,isolatedCallbackReady:true};
 return createGreenpDevLaunch({mode:'isolated-greenp-dev',authenticate:async()=>({id:'internal-user',active:true}),
 authorizeQa:async()=>true,resolvePlacement:async()=>placement,
 readContractApproval:async()=>({approved:true,placementId:placement.id}),
 readOfficialQaApproval:async()=>({providerConfirmed:true,appFreeMobileWeb:true,placementId:placement.id,expiresAt:2}),
 now:()=>1,getOrCreateProviderAlias:async()=> 'gp_'+'a'.repeat(32),...overrides});
}
test('only independently cleared QA produces official-host link; no internal IDs or extras',async()=>{
 const outcome=await fixture()({adid:'not-sent',actorId:'not-used'});
 assert.equal(outcome.state,'QA_LINK_READY');
 const url=new URL(outcome.url);
 assert.equal(url.origin+url.pathname,'https://api.greenp.kr/quiz_offerwall.html');
 assert.deepEqual([...url.searchParams],[['appcode','synthetic_code'],['app_uid','gp_'+'a'.repeat(32)]]);
 assert.equal(outcome.payoutEnabled,false);
});
test('denies every missing gate before pseudonym allocation and returns no URL',async()=>{
 for(const [input,state] of [
  [{mode:'production'},'OFF'],[{authenticate:async()=>null},'DENIED'],
  [{authorizeQa:async()=>false},'DENIED'],
  [{resolvePlacement:async()=>({id:'test-placement',appcode:'synthetic_code',environment:'isolated-qa',deploymentApproved:true})},'PLACEMENT_BLOCKED'],
  [{readContractApproval:async()=>({approved:true,placementId:'different-place'})},'CONTRACT_BLOCKED'],
  [{readOfficialQaApproval:async()=>({providerConfirmed:true,placementId:'test-placement',expiresAt:2})},'QA_BLOCKED'],
  [{now:()=>2},'QA_BLOCKED'],
 ]) {
  let calls=0;
  const result=await fixture({...input,getOrCreateProviderAlias:async()=>{calls++;}})({deploymentApproved:true});
  assert.deepEqual(result,{state,payoutEnabled:false});
  assert.equal(calls,0);
 }
});
test('alias errors fail closed and do not expose an internal identity or error',async()=>{
 assert.deepEqual(await fixture({getOrCreateProviderAlias:async()=> 'internal-user'})({}),{state:'QA_UNAVAILABLE',payoutEnabled:false});
 assert.deepEqual(await fixture({resolvePlacement:async()=>{throw Error('sensitive-error');}})({}),{state:'QA_UNAVAILABLE',payoutEnabled:false});
});

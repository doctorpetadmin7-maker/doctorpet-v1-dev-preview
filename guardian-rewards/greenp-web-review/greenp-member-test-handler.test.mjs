import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGreenpMemberTestHandler} from './greenp-member-test-handler.mjs';
const memberId='a0b1c2d3-5678-4123-9123-123412341234';
const readMember=()=>({authUserId:memberId,memberId,active:true,registered:true,source:'work-member-dev'});
const env={DP_GREENP_TEST_MODE:'isolated-greenp-dev',DP_GREENP_TEST_APPCODE:'qa_fixture',DP_GREENP_TEST_CONSENT_VERSION:'greenp-dev-v1'};
const req=()=>new Request('https://test.invalid/internal/qa/greenp/launch');
const adapters={
 readVerifiedWorkMember:readMember,authorizeQa:()=>true,
 readGreenpConsent:q=>({...q,accepted:true,revoked:false}),
 resolvePlacement:()=>({id:'qa-approved',environment:'isolated-qa',isolatedCallbackReady:true,deploymentApproved:true}),
 readContractApproval:()=>({approved:true,placementId:'qa-approved'}),
 readOfficialQaApproval:()=>({providerConfirmed:true,appFreeMobileWeb:true,placementId:'qa-approved',expiresAt:2}),
 getOrCreateProviderAlias:()=> 'gp_'+'1'.repeat(32),now:()=>1,
};
test('same authenticated existing standalone member without clinic may get official isolated TEST URL; no ID in URL',async()=>{
 const r=await createGreenpMemberTestHandler(env,adapters)(req());
 assert.equal(r.status,303);
 assert.equal(r.headers.get('cache-control'),'private, no-store');
 const url=new URL(r.headers.get('location'));
 assert.equal(url.origin+url.pathname,'https://api.greenp.kr/quiz_offerwall.html');
 assert.deepEqual([...url.searchParams],[['appcode','qa_fixture'],['app_uid','gp_'+'1'.repeat(32)]]);
 assert.ok(!url.href.includes(memberId));
});
test('missing deterministic proof or revoked/current mismatch never allocates alias and exposes no launch link',async()=>{
 for(const overrides of [{readVerifiedWorkMember:()=>({...readMember(),registered:false})},
 {readVerifiedWorkMember:()=>({...readMember(),memberId:'other'})},{authorizeQa:()=>false},
 {readGreenpConsent:q=>({...q,accepted:true,revoked:true})},
 {readGreenpConsent:q=>({...q,accepted:true,revoked:false,version:'greenp-dev-old'})},
 {readOfficialQaApproval:()=>null}]){
  const r=await createGreenpMemberTestHandler(env,{...adapters,...overrides,getOrCreateProviderAlias:()=>assert.fail()})(req());
  assert.equal(r.status,404);
  assert.equal(r.headers.get('location'),null);
 }
});
test('OFF short-circuits before Work membership read',async()=>{
 const r=await createGreenpMemberTestHandler({...env,DP_GREENP_TEST_MODE:'off'},{...adapters,readVerifiedWorkMember:()=>assert.fail()})(req());
 assert.equal(r.status,404);
});

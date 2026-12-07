import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createOwnerTnkTestLaunch} from './owner-tnk-test-launch.mjs';
const origin='https://drpet.kr';
const own={verified:true,active:true,kind:'hospital',isOwner:true,roomId:'room-1',personId:'person-1',hospitalId:'clinic-1'};
const cfg={ownerApproved:true,callbackIsolated:true,productionEnabled:false,mode:'TEST',appId:'owner_test_1',guardianAppId:'guardian_test_1'};
const request=(o=origin,method='POST')=>new Request(origin+'/internal/owner-test',{method,headers:{origin:o}});
function run(overrides={},q=request()) {
 let called=0;
 const f=createOwnerTnkTestLaunch({mode:'dev-owner-tnk-test',ownerOrigin:origin,testPlacement:cfg,authenticate:async()=>({active:true,personId:'person-1'}),isAllowedDevActor:async()=>true,authorizeOwnRoom:async()=>own,getOrCreateOpaqueSubject:async()=>{called++;return 'ow_'+'a'.repeat(32);},...overrides});
 return f({request:q,roomId:'room-1'}).then(async r=>({status:r.status,body:await r.json(),cache:r.headers.get('cache-control'),called}));
}
test('owner uses isolated test with only provider ID and opaque participant',async()=>{
 const r=await run();assert.equal(r.status,200);assert.equal(r.called,1);assert.equal(r.cache,'no-store');
 assert.equal(r.body.cashWithdrawalEnabled,false);const u=new URL(r.body.url);assert.equal(u.origin,'https://api3.tnkfactory.com');
 assert.deepEqual([...u.searchParams.keys()],['app_id','md_user_nm']);assert.ok(!r.body.url.includes('person-1'));
});
for(const [name,opts,q,code] of [
 ['guardian placement cannot be reused',{testPlacement:{...cfg,appId:'GUARDIAN_TEST_1'}},undefined,503],
 ['callback must be isolated',{testPlacement:{...cfg,callbackIsolated:false}},undefined,503],
 ['production mode rejected',{mode:'production'},undefined,503],
 ['other origin rejected',{},request('https://example.invalid'),403],
 ['non-owner rejected',{authorizeOwnRoom:async()=>({...own,isOwner:false})},undefined,403],
 ['other owner scope rejected',{authorizeOwnRoom:async()=>({...own,personId:'other'})},undefined,403],
 ['allowlist is required',{isAllowedDevActor:async()=>false},undefined,403],
 ['GET does not launch',{},request(origin,'GET'),405],
]){
 test(name,async()=>{const r=await run(opts,q);assert.equal(r.status,code);assert.equal(r.called,0);assert.equal(r.body.url,undefined);});
}
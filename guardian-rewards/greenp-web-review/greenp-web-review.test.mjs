import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGreenpWebReview,greenpWebStatus} from './greenp-web-review.mjs';
const fixture={source:'synthetic-fixture',provider:'greenp',placement:'fixture_owner',transactionId:'txn_1',subject:'gp_'+'a'.repeat(32),outcome:'COMPLETE',rewardPoints:'100'};
const review=readCanonicalReceipt=>createGreenpWebReview({mode:'isolated-local-review',readCanonicalReceipt});

test('entry stays disabled with no launch destination or payout',()=>{
  assert.deepEqual(greenpWebStatus(),{provider:'greenp',enabled:false,state:'PARTNER_APPROVAL_REQUIRED',payoutEnabled:false});
  assert.throws(()=>createGreenpWebReview({mode:'production',readCanonicalReceipt(){}}),/LOCAL_REVIEW_REQUIRED/);
});
test('models URL only on reserved invalid host with a fixture placement and pseudonym',()=>{
 const r=review(()=>null), url=new URL(r.buildLaunchFixture({appcode:'fixture_owner',appUid:fixture.subject,adid:'omit'}));
 assert.equal(url.origin,'https://greenp-fixture.invalid');
 assert.equal(url.pathname,'/quiz_offerwall.html');
 assert.deepEqual([...url.searchParams],[['appcode','fixture_owner'],['app_uid',fixture.subject]]);
 assert.equal(r.buildLaunchFixture({appcode:'real-placement',appUid:fixture.subject}),null);
 assert.equal(r.buildLaunchFixture({appcode:'fixture_owner',appUid:'owner@example.invalid'}),null);
});
test('matches repeated fixture events from canonical read only',async()=>{
 const keys=[];
 const r=review(key=>{keys.push(key);return fixture;});
 assert.equal((await r.reconcileFixture(fixture)).state,'MATCHED');
 assert.equal((await r.reconcileFixture(fixture)).state,'MATCHED');
 assert.deepEqual(keys,[{provider:'greenp',placement:'fixture_owner',transactionId:'txn_1'},{provider:'greenp',placement:'fixture_owner',transactionId:'txn_1'}]);
 assert.equal((await r.reconcileFixture({...fixture,rewardPoints:'101'})).state,'CONFLICT');
 assert.equal((await r.reconcileFixture({...fixture,outcome:'REVERSAL'})).state,'CONFLICT');
});
test('unrecorded, invalid and unavailable stay distinct and never award',async()=>{
 assert.deepEqual(await review(()=>null).reconcileFixture(fixture),{state:'NOT_RECORDED',payoutEnabled:false});
 assert.equal((await review(()=>{throw new Error('not echoed');}).reconcileFixture(fixture)).state,'UNAVAILABLE');
 assert.equal((await review(()=>assert.fail('must not read')).reconcileFixture({...fixture,source:'vendor'})).state,'INVALID_FIXTURE');
});

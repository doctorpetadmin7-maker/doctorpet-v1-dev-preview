import assert from 'node:assert/strict';
import {test} from 'node:test';
import {quotePointSplit} from './point-split.mjs';

const base = {guardianIntendedPool: 100000, hospitalBasisPoints: 1000,
  guardianPlannedPoints: 90000, tnkVisiblePoints: 90000};
test('10%: guardian 90000 + hospital 10000, ready only in DEV', () => {
  const q = quotePointSplit(base);
  assert.deepEqual([q.guardianPoints,q.hospitalPoints],[90000n,10000n]);
  assert.equal(q.ready,true); assert.equal(q.postingEnabled,false);
  assert.equal(q.referralPoints,0n); assert.ok(Object.isFrozen(q));
});
test('5% is explicit and no policy default is applied', () => {
  const q = quotePointSplit({...base,hospitalBasisPoints:500,guardianPlannedPoints:95000,tnkVisiblePoints:95000});
  assert.deepEqual([q.guardianPoints,q.hospitalPoints],[95000n,5000n]);
  assert.throws(()=>quotePointSplit({...base,hospitalBasisPoints:undefined}),RangeError);
});
test('hospital floors and guardian keeps the remainder with exact conservation', () => {
  for(let pool=0n;pool<241n;pool++) for(const rate of [0,500,1000,3333,10000]) {
    const hospital=pool*BigInt(rate)/10000n;
    const q=quotePointSplit({...base,guardianIntendedPool:pool,hospitalBasisPoints:rate,
      guardianPlannedPoints:pool-hospital,tnkVisiblePoints:pool-hospital});
    assert.equal(q.hospitalPoints,hospital);
    assert.equal(q.hospitalPoints+q.guardianPoints,pool);
  }
});
test('no readiness if visible promise is unavailable or disagrees with promised guardian net', () => {
  for(const [visible,status] of [[null,'TNK_PROMISE_UNVERIFIED'],[100000,'TNK_PROMISE_MISMATCH'],[89999,'TNK_PROMISE_MISMATCH']]){
    const q=quotePointSplit({...base,tnkVisiblePoints:visible});
    assert.deepEqual([q.ready,q.status],[false,status]);
  }
});
test('TNK and nominal guardian points agreeing is insufficient if they disagree with the split',()=>{
  const q=quotePointSplit({...base,guardianPlannedPoints:100000,tnkVisiblePoints:100000});
  assert.deepEqual([q.ready,q.status],[false,'GUARDIAN_PLAN_MISMATCH']);
});
test('reject negative, unsafe, string, fractional and unbounded rate input',()=>{
  for(const value of [-1,-1n,1.2,Number.MAX_SAFE_INTEGER+1,'100000',Infinity]){
    assert.throws(()=>quotePointSplit({...base,guardianIntendedPool:value}),TypeError);
    assert.throws(()=>quotePointSplit({...base,tnkVisiblePoints:value}),TypeError);
  }
  for(const rate of [-1,1.1,'500',10001,Infinity])
    assert.throws(()=>quotePointSplit({...base,hospitalBasisPoints:rate}),RangeError);
});
test('exact bigint at scale, isolated referral, quote does not debit or mutate previous credits',()=>{
  const pool=900719925474099301n,hospital=pool/10n,existing=Object.freeze({guardianPoints:7000n});
  const q=quotePointSplit({...base,guardianIntendedPool:pool,guardianPlannedPoints:pool-hospital,
    tnkVisiblePoints:pool-hospital,previousCredit:existing,referralPoints:50n});
  assert.equal(q.ready,true);
  assert.equal(q.hospitalPoints+q.guardianPoints,pool);
  assert.equal(q.referralPoints,0n);
  assert.equal(existing.guardianPoints,7000n);
});

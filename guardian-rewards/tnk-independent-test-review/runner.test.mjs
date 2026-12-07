import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CAMPAIGN, independentTestPlan, createFixtureRunner} from './runner.mjs';
const bind={environment:'DEV_ONLY',providerState:'TEST',placement:'dev-placement',currentPlacement:'current-placement',isolatedStore:true,isolatedCallback:true};
const plan=independentTestPlan(bind), participant='dp_'+'t'.repeat(32);
const valid={placement:plan.placement,participant,campaign:CAMPAIGN,points:100,sequence:'dev-001'};
const runner=()=>createFixtureRunner({plan,participant,verifyFixture:async v=>v.marker===true?v.envelope:null});
const submit=(r,envelope=valid,marker=true)=>r.receive({marker,envelope});
test('requires isolated DEV store, test placement, isolated callback and different active placement',()=>{
  for(const o of [{environment:'PROD'},{providerState:'LIVE'},{placement:bind.currentPlacement},{isolatedStore:false},{isolatedCallback:false}])
    assert.equal(independentTestPlan({...bind,...o}).status,'UNAVAILABLE');
});
test('requires synthetic test participant, excludes diagnostic identity',()=>{
  for(const p of ['patient','dp_qa_tnk_dashboard','dp_00000000000000000000'])
    assert.throws(()=>createFixtureRunner({plan,participant:p,verifyFixture:async()=>null}));
});
test('only independently verified, exact campaign and exact 100P with same placement and participant',async()=>{
  const r=runner();
  for(const m of [{placement:bind.currentPlacement},{participant:'dp_'+'z'.repeat(32)},{campaign:'other'},{points:1},{points:'100'},{sequence:''}])
    assert.equal(await submit(r,{...valid,...m}),'REJECTED');
  assert.equal(await submit(r,valid,false),'REJECTED');
  assert.deepEqual(r.diagnostics(),{fixturePoints:0,vendorProven:false,liveCredit:false});
});
test('one fixture record, concurrent retry, separate sequence refused; never claims vendor proof',async()=>{
  const r=runner();
  assert.deepEqual(await Promise.all([submit(r), submit(r)]),['FIXTURE_RECORDED','DUPLICATE']);
  assert.equal(await submit(r,{...valid,sequence:'dev-002'}),'RUN_CONSUMED');
  assert.deepEqual(r.diagnostics(),{fixturePoints:100,vendorProven:false,liveCredit:false});
});

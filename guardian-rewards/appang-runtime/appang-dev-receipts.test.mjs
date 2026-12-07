import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAppangDevReceiptHandler} from './appang-dev-receipts.mjs';

const approved = 'ap_' + 'a'.repeat(32);
const sample = overrides => new URLSearchParams({sid:'event-1',ud:approved,p:'150',r:'50',ai:'23',...overrides});
function fixture() {
  const receipts = new Map();
  const receive = createAppangDevReceiptHandler({
    mode:'dev-measurement', isApprovedParticipant:async id => id === approved,
    store:{ async insertOnce(receipt) {
      if (receipts.has(receipt.sequenceId)) return 'duplicate';
      receipts.set(receipt.sequenceId, receipt);
      return 'inserted';
    }},
  });
  return {receive, receipts};
}

test('records only normalized, explicitly unverified evidence and separates values', async () => {
  const {receive,receipts} = fixture();
  assert.deepEqual(await receive(sample()),{status:200,outcome:'recorded'});
  assert.deepEqual(receipts.get('event-1'),{
    sequenceId:'event-1',participantId:approved,adId:'23',publisherPrice:150,
    userReward:50,verification:'unverified',mode:'dev-measurement',
  });
});

test('acknowledges sequences once without overwriting concurrent conflicting retries', async () => {
  const {receive,receipts} = fixture();
  const results = await Promise.all([receive(sample()),receive(sample({r:'75'}))]);
  assert.deepEqual(results.map(r=>r.outcome).sort(), ['duplicate','recorded']);
  assert.equal(receipts.size,1);
  assert.equal(receipts.get('event-1').userReward,50);
});

test('rejects malformed, repeated or extra fields and unapproved test participants', async () => {
  const {receive,receipts} = fixture();
  const repeated = sample();
  repeated.append('p','400');
  for (const invalid of [null, repeated, sample({extra:'not-stored'}), sample({p:'-1'}), sample({r:'1.5'}), sample({sid:''})]) {
    assert.equal((await receive(invalid)).status,400);
  }
  assert.equal((await receive(sample({ud:'ap_'+'b'.repeat(32)}))).status,403);
  assert.equal(receipts.size,0);
});

test('does not acknowledge a failed store or expose its errors', async () => {
  const receive = createAppangDevReceiptHandler({
    mode:'dev-measurement', isApprovedParticipant:() => true,
    store:{async insertOnce(){throw new Error('private storage details');}},
  });
  assert.deepEqual(await receive(sample()),{status:503,outcome:'storage-unavailable'});
});

test('refuses missing DEV config and production mode', () => {
  assert.throws(()=>createAppangDevReceiptHandler(),/CONFIG_REQUIRED/);
  assert.throws(()=>createAppangDevReceiptHandler({mode:'production',isApprovedParticipant:()=>true,store:{insertOnce(){}}}),/CONFIG_REQUIRED/);
});

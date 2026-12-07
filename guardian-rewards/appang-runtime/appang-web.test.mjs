import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildAppangTestUrl,createAppangParticipantId} from './appang-web.mjs';

const testKey = 'synthetic'.padEnd(32,'x');
const participantId = 'ap_'+'ab'.repeat(16);

test('builds the fixed NAS WEB test destination with a stable per-provider identifier', () => {
  const args = {appKey:testKey,participantId};
  const url = new URL(buildAppangTestUrl(args));
  assert.equal(buildAppangTestUrl(args),url.href);
  assert.equal(url.origin+url.pathname,'https://ow.appang.kr/oww');
  assert.deepEqual([...url.searchParams],[['ak',testKey],['uid',participantId],['ud',participantId],['tm','1']]);
  assert.equal(url.hash,'');
});

test('query values cannot inject another parameter or disable test mode', () => {
  const key = '&tm=0+#'.padEnd(32,'x');
  const url = new URL(buildAppangTestUrl({appKey:key,participantId,testMode:false}));
  assert.equal(url.searchParams.get('ak'),key);
  assert.deepEqual(url.searchParams.getAll('tm'),['1']);
  assert.equal(url.hash,'');
});

test('fails closed without an issued-format key and a service-generated pseudonym', () => {
  for (const appKey of [null,'','a'.repeat(31),'b'.repeat(33),' '.padEnd(32,'x')]) {
    assert.throws(()=>buildAppangTestUrl({appKey,participantId}),/KEY_REQUIRED/);
  }
  for (const id of [null,'member@example.invalid','01000000000','pair-'+'1'.repeat(32),'dp_'+'a'.repeat(32)]) {
    assert.throws(()=>buildAppangTestUrl({appKey:testKey,participantId:id}),/ID_REQUIRED/);
  }
});

test('allocates independent random Appang participant pseudonyms', () => {
  const ids = Array.from({length:8},createAppangParticipantId);
  assert.ok(ids.every(id=>/^ap_[a-f0-9]{32}$/.test(id)));
  assert.equal(new Set(ids).size,ids.length);
});

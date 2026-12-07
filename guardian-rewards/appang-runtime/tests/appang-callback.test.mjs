import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {handleAppangCallback} from '../appang-callback.mjs';

const origin = 'https://doctorpet-clinic-pair-trial.suppoess77.chatgpt.site';
const callbackPrefix = '/api/rewards/appang/callback-test/';
const secret = 'a'.repeat(64), token = 'ap_' + '1'.repeat(32);
const defaults = {sid:'seq-001', ud:token, p:'200', r:'100', ai:'ad-20'};
const schema = await Promise.all(['0015_guest_room_store.sql', '0031_tnk_rewards.sql', '0034_appang_guardian_pilot.sql']
  .map(file => readFile(new URL('../drizzle/' + file, import.meta.url), 'utf8')));

function appangFixture(t) {
  const sqlite = new DatabaseSync(':memory:');
  t.after(() => sqlite.close());
  sqlite.exec('PRAGMA foreign_keys=ON;');
  schema.forEach(sql => sqlite.exec(sql));
  const room = 'pair-'+'1'.repeat(32), clinic = '0'.repeat(18), hospital = 'synthetic-hospital';
  sqlite.prepare(`INSERT INTO dp_guardian_guest_rooms
    (id,clinic,hospital_id,token_hash,guardian_name,phone,pet_name,species,notice_version,notice_digest,created_at)
    VALUES (?,?,?,?,'synthetic','0','synthetic','dog',1,?,0)`).run(room, clinic, hospital, '2'.repeat(64), '3'.repeat(64));
  sqlite.prepare('INSERT INTO dp_appang_pilot_room (slot,room_id,clinic,hospital_id,token,consent_at_ms) VALUES (1,?,?,?,?,0)')
    .run(room, clinic, hospital, token);
  const DB = {
    failAt: -1,
    prepare(query) {
      return {bind(...args) {
        const statement = sqlite.prepare(query);
        return {
          execute() { return {success:true, meta:{changes:statement.run(...args).changes}}; },
          async first() { return statement.get(...args) ?? null; }
        };
      }};
    },
    async batch(statements) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const results = statements.map((statement,index) => {
          if (index === DB.failAt) throw Error('simulated D1 interruption');
          return statement.execute();
        });
        sqlite.exec('COMMIT');
        return results;
      } catch (error) { sqlite.exec('ROLLBACK'); throw error; }
    }
  };
  const env = {DB, DP_APPANG_CALLBACK_SECRET:secret};
  function send(changes={}, options={}) {
    const params = new URLSearchParams({...defaults,...changes});
    const query = options.query ?? params.toString();
    const url = (options.origin ?? origin)+(options.prefix ?? callbackPrefix)+(options.secret ?? secret)+'?'+query;
    return handleAppangCallback(new Request(url, {method:options.method ?? 'GET', body:options.body}), options.env ?? env);
  }
  const count = table => sqlite.prepare('SELECT COUNT(*) AS n FROM '+table).get().n;
  return {sqlite, DB, env, send, count};
}

test('an authenticated enrolled callback records exact test strings and never credits regular guardian or clinic ledgers', async t => {
  const f = appangFixture(t);
  const result = await f.send({r:'9007199254740993.00',p:'000200.0'});
  assert.equal(result.status,200);
  assert.deepEqual(await result.json(),{ok:true,provider:'appang',status:'PILOT_TEST_CREDITED',duplicate:false});
  assert.equal(result.headers.get('cache-control'),'no-store');
  const row = f.sqlite.prepare('SELECT publisher_won, points FROM dp_appang_pilot_points').get();
  assert.equal(row.publisher_won,'200');
  assert.equal(row.points,'9007199254740993');
  assert.equal(f.count('dp_tnk_point_ledger'),0);
  assert.equal(f.count('dp_tnk_hospital_attribution_pending'),0);
  assert.equal((await f.send({sid:'zero',ai:'zero',p:'0',r:'0'})).status,200);
});

test('simultaneous retries and new sequences for the same member and ad acknowledge once without duplicate test credit', async t => {
  const f = appangFixture(t);
  const sequenceIds = ['seq-a','seq-b','seq-c','seq-a','seq-c','seq-b'];
  const responses = await Promise.all(sequenceIds.map(sid => f.send({sid})));
  assert.ok(responses.every(response => response.status===200));
  const receipts = await Promise.all(responses.map(response => response.json()));
  assert.equal(receipts.filter(receipt=>!receipt.duplicate).length,1);
  assert.equal(f.count('dp_appang_pilot_receipts'),3);
  assert.equal(f.count('dp_appang_pilot_points'),1);
  // Also reserve suppressed duplicate sequences against earning on another ad.
  assert.equal((await f.send({sid:'seq-c',ai:'different-ad'})).status,409);
  assert.equal((await f.send({sid:'seq-a',p:'201'})).status,409);
  assert.equal((await f.send({sid:'seq-d',r:'101'})).status,409);
  assert.equal(f.count('dp_appang_pilot_points'),1);
});

test('missing, repeated, unrecognized or invalid macros and non-integral amounts are rejected before storage', async t => {
  const f = appangFixture(t);
  const base = new URLSearchParams(defaults);
  for (const key of base.keys()) {
    const query = new URLSearchParams(base);
    query.delete(key);
    assert.equal((await f.send({}, {query:query.toString()})).status,400);
    query.set(key,'');
    assert.equal((await f.send({}, {query:query.toString()})).status,400);
  }
  for (const extra of ['&r=100','&uid=unused','&ud=%','&other='+'a'.repeat(2050)])
    assert.equal((await f.send({}, {query:base.toString()+extra})).status,400);
  for (const invalid of ['-1','1.001','10e1','100x00','0x10',' '.repeat(1),'9'.repeat(20)])
    assert.equal((await f.send({r:invalid})).status,400);
  for (const invalid of [{ai:'[AD_ID]'},{sid:'a/b'},{ud:'dp_'+'1'.repeat(32)}])
    assert.equal((await f.send(invalid)).status,400);
  assert.equal(f.count('dp_appang_pilot_receipts'),0);
});

test('only the bound callback path and enrolled test member can write', async t => {
  const f = appangFixture(t);
  for (const options of [{secret:'b'.repeat(64)}, {prefix:'/api/rewards/appang/callback/'},
    {origin:'https://example.invalid'}, {env:{DB:f.DB}}]) {
    assert.equal((await f.send({},options)).status,404);
  }
  assert.equal((await f.send({ud:'ap_'+'2'.repeat(32)})).status,403);
  assert.equal((await f.send({}, {method:'DELETE'})).status,405);
  assert.equal((await f.send({}, {method:'POST',body:'r=1000'})).status,400);
  assert.equal(f.count('dp_appang_pilot_points'),0);
  assert.equal(f.count('dp_appang_pilot_receipts'),0);
  assert.equal((await f.send({}, {method:'POST'})).status,200);
});

test('an interrupted transaction leaves no orphan receipt; a later NAS retry succeeds once', async t => {
  const f = appangFixture(t);
  f.DB.failAt = 1;
  assert.equal((await f.send()).status,503);
  assert.equal(f.count('dp_appang_pilot_receipts'),0);
  assert.equal(f.count('dp_appang_pilot_points'),0);
  f.DB.failAt = -1;
  assert.equal((await f.send()).status,200);
  const retry = await f.send({r:'0100.000'});
  assert.equal(retry.status,200);
  assert.equal((await retry.json()).duplicate,true);
  assert.equal(f.count('dp_appang_pilot_points'),1);
});

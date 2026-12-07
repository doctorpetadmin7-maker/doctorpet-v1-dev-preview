import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {TNK_POLICY_VERSION, tnkReadiness, handleGuardianTnkRewards, handleTnkCallback} from '../tnk-rewards.mjs';

const origin = 'https://doctorpet-clinic-pair-trial.suppoess77.chatgpt.site';
const clinic = '386000001020110005', hospital = '11111111-1111-4111-8111-111111111111';
const otherHospital = '22222222-2222-4222-8222-222222222222';
const roomId = 'pair-' + '1'.repeat(32), otherRoom = 'pair-' + '2'.repeat(32);
const scope = {role: 'guardian', clinic, hospitalId: hospital, roomId};
let schema;
const nativeDigest = crypto.subtle.digest.bind(crypto.subtle);
before(async () => {
  schema = (await Promise.all(['0015_guest_room_store.sql', '0031_tnk_rewards.sql', '0032_tnk_dashboard_test_receipts.sql', '0033_tnk_guardian_pilot.sql'].map(file => readFile(new URL('../drizzle/' + file, import.meta.url), 'utf8')))).join('\n');
  // Node lacks Workers' documented MD5 WebCrypto extension. Only this legacy
  // digest is adapted; production code and real SQLite transactions run intact.
  crypto.subtle.digest = async (algorithm, data) => String(algorithm).toUpperCase() === 'MD5'
    ? Uint8Array.from(createHash('md5').update(data).digest()).buffer : nativeDigest(algorithm, data);
});
after(() => { crypto.subtle.digest = nativeDigest; });

function fixture() {
  const sql = new DatabaseSync(':memory:');
  sql.exec('PRAGMA foreign_keys=ON;');
  sql.exec(schema);
  for (const [id, identity] of [[roomId, 'a'], [otherRoom, 'b']]) {
    sql.prepare(`INSERT INTO dp_guardian_guest_rooms
      (id,clinic,hospital_id,token_hash,guardian_name,phone,pet_name,species,notice_version,notice_digest,created_at)
      VALUES(?,?,?,?,'synthetic guardian','00000000000','synthetic pet','dog',1,?,0)`)
      .run(id, clinic, hospital, identity.repeat(64), 'f'.repeat(64));
  }
  const state = {failBatchAt: -1, calls: 0};
  const DB = {
    prepare(source) {
      const statement = sql.prepare(source);
      let parameters = [];
      return {
        bind(...values) { parameters = values; return this; },
        async first() { state.calls++; return statement.get(...parameters) || null; },
        async all() { state.calls++; return {success: true, results: statement.all(...parameters)}; },
        execute() { state.calls++; const result = statement.run(...parameters); return {success: true, meta: {changes: Number(result.changes)}}; },
        async run() { return this.execute(); }
      };
    },
    async batch(statements) {
      sql.exec('BEGIN IMMEDIATE');
      try {
        const results = statements.map((statement, index) => {
          if (state.failBatchAt === index) throw Error('synthetic storage failure');
          return statement.execute();
        });
        sql.exec('COMMIT');
        return results;
      } catch (error) { sql.exec('ROLLBACK'); throw error; }
    }
  };
  const env = {DB, DP_TNK_MODE: 'live', DP_TNK_APPROVED: 'on', DP_TNK_POLICY_VERSION: TNK_POLICY_VERSION,
    DP_TNK_APP_ID: 'synthetic-placement', DP_TNK_APP_KEY: 'synthetic-test-key-no-network', DP_TNK_CALLBACK_SECRET: 'a'.repeat(64)};
  const guardian = (path = 'status', options = {}) => {
    const method = options.method || (path === 'launch' ? 'POST' : 'GET');
    const headers = {origin, ...(method === 'POST' ? {'content-type': 'application/json'} : {}), ...options.headers};
    const request = new Request(origin + '/api/rewards/' + path, {method, headers,
      ...(method === 'POST' ? {body: options.body ?? JSON.stringify({consent: true})} : {})});
    return handleGuardianTnkRewards({request, db: DB, env: options.env || env, scope: options.scope ?? scope});
  };
  const parameters = (token, overrides = {}) => {
    const fields = {seq_id: 'reward:2026/12+07=1', pay_pnt: '125', md_user_nm: token, app_id: '12345',
      pay_dt: '1796626800000', app_nm: '합성 테스트 광고', pay_amt: '1000', actn_id: '4', ...overrides};
    fields.md_chk = createHash('md5').update(env.DP_TNK_APP_KEY + fields.md_user_nm + fields.seq_id).digest('hex');
    return new URLSearchParams(fields);
  };
  const callback = (params, options = {}) => {
    const method = options.method || 'POST';
    const endpoint = options.diagnostic ? 'callback-test' : 'callback';
    return handleTnkCallback(new Request((options.origin || origin) + '/api/rewards/tnk/' + endpoint + '/' + (options.secret || env.DP_TNK_CALLBACK_SECRET) + (options.query || ''),
      {method, headers: {'content-type': 'application/x-www-form-urlencoded; charset=UTF-8', ...options.headers},
        ...(method === 'POST' ? {body: options.bytes ?? params.toString(), ...(options.duplex ? {duplex: 'half'} : {})} : {})}), options.env || env);
  };
  const count = table => sql.prepare('SELECT COUNT(*) AS count FROM ' + table).get().count;
  return {sql, state, DB, env, guardian, parameters, callback, count};
}
const launch = async f => {
  const response = await f.guardian('launch');
  assert.equal(response.status, 200);
  return response.json();
};
const countFinancial = f => ['dp_tnk_receipts', 'dp_tnk_point_ledger', 'dp_tnk_hospital_attribution_pending'].map(table => f.count(table));

function pilotFixture() {
  const f = fixture();
  f.env.DP_TNK_MODE = 'off';
  delete f.env.DP_TNK_APPROVED;
  f.env.DP_TNK_PILOT_TOKEN = 'c'.repeat(64);
  f.env.DP_TNK_PILOT_UNTIL = String(Date.now() + 3600000);
  const headers = {'X-DrPet-TNK-Pilot': f.env.DP_TNK_PILOT_TOKEN};
  const pilot = (path, options={}) => f.guardian(path, {headers, ...options});
  return {...f, headers, pilot};
}

test('private mobile pilot requires an authenticated guardian, valid short-lived invitation and explicit consent before claiming the sole room', async () => {
  const f = pilotFixture();
  const details = await (await f.pilot('status')).json();
  assert.equal(details.available, false);
  assert.equal(details.pilotAvailable, true);
  assert.equal(details.testBalancePoints, '0');
  assert.equal((await (await f.guardian()).json()).pilotAvailable, false);
  assert.equal((await f.guardian('launch')).status, 503);
  assert.equal((await f.pilot('launch',{scope:{...scope,role:'owner'}})).status, 403);
  assert.equal((await f.pilot('launch',{scope:{...scope,hospitalId:otherHospital}})).status, 403);
  assert.equal((await f.pilot('launch',{headers:{...f.headers,origin:'https://untrusted.example'}})).status, 403);
  assert.equal((await f.pilot('launch',{body:'{"consent":false}'})).status, 400);
  const bad = {...f.headers,'X-DrPet-TNK-Pilot':'d'.repeat(64)};
  assert.equal((await f.pilot('launch',{headers:bad})).status, 403);
  const until = f.env.DP_TNK_PILOT_UNTIL;
  for (const invalid of [Date.now()-1000,Date.now()+3*86400000,'NaN','']) {
    f.env.DP_TNK_PILOT_UNTIL = String(invalid);
    assert.equal((await f.pilot('launch')).status, 403);
  }
  f.env.DP_TNK_PILOT_UNTIL = until;
  f.env.DP_TNK_APPROVED = 'on';
  assert.equal((await f.pilot('launch')).status, 403);
  assert.equal(f.count('dp_tnk_pilot_room'), 0);
  assert.deepEqual(countFinancial(f), [0,0,0]);
  f.sql.close();
});

test('concurrent pilot claims by different authenticated rooms have one winner; its token is stable and never sent to the paid participant table', async () => {
  const f = pilotFixture(), rooms = [roomId,otherRoom];
  const responses = await Promise.all(rooms.map(id => f.pilot('launch',{scope:{...scope,roomId:id}})));
  assert.deepEqual(responses.map(r=>r.status).sort(), [200,403]);
  const winner = responses.findIndex(r=>r.status===200), loser = 1-winner;
  const issued = await responses[winner].json();
  assert.equal(issued.mode, 'TEST_PILOT');
  const external = new URL(issued.url);
  assert.equal(external.origin, 'https://api3.tnkfactory.com');
  assert.deepEqual([...external.searchParams.keys()].sort(), ['app_id','md_user_nm']);
  assert.equal(external.searchParams.get('md_user_nm'), issued.participantToken);
  assert.equal(issued.url.includes(f.env.DP_TNK_PILOT_TOKEN), false);
  for (const i of [winner,loser]) {
    const data = await (await f.pilot('status',{scope:{...scope,roomId:rooms[i]}})).json();
    assert.equal(data.pilotAvailable, i===winner);
  }
  const again = await (await f.pilot('launch',{scope:{...scope,roomId:rooms[winner]}})).json();
  assert.equal(again.participantToken,issued.participantToken);
  assert.equal(f.count('dp_tnk_pilot_room'),1);
  assert.equal(f.count('dp_tnk_participants'),0);
  f.sql.close();
});

test('only signed callbacks for the enrolled pilot and verified test offer credit; expiry drains late delivery and preserves isolated per-room test balance', async () => {
  const f = pilotFixture(), {participantToken} = await (await f.pilot('launch')).json();
  const known = {app_nm:'Tnk Reward Test (Web)',app_id:'98765',pay_pnt:'1',pay_amt:'1.0'};
  const diagnostic = {diagnostic:true};
  const params = f.parameters(participantToken,known);
  const expired = Date.now()-1000;
  f.env.DP_TNK_PILOT_UNTIL = String(expired);
  assert.equal((await f.pilot('launch')).status,403);
  assert.equal((await f.callback(params)).status,403);
  assert.equal((await f.callback(f.parameters(participantToken,{...known,app_nm:'Another test campaign'}),diagnostic)).status,403);
  assert.equal((await f.callback(f.parameters('dp_'+'Z'.repeat(32),known),diagnostic)).status,403);
  const bogus = new URLSearchParams(params); bogus.set('md_chk','0'.repeat(32));
  assert.equal((await f.callback(bogus,diagnostic)).status,403);
  assert.equal(f.count('dp_tnk_pilot_points'),0);
  const responses = await Promise.all([f.callback(params,diagnostic), f.callback(params,diagnostic)]);
  assert.deepEqual(responses.map(r=>r.status),[200,200]);
  const bodies = await Promise.all(responses.map(r=>r.json()));
  assert.equal(bodies.every(r=>r.status==='PILOT_TEST_CREDITED'),true);
  assert.equal(bodies.filter(r=>!r.duplicate).length,1);
  assert.equal((await f.callback(f.parameters(participantToken,{...known,pay_pnt:'999'}),diagnostic)).status,409);
  const own = await (await f.guardian()).json();
  assert.equal(own.testBalancePoints,'1'); assert.equal(own.balancePoints,'0'); assert.equal(own.pilotAvailable,false);
  const other = await (await f.guardian('status',{scope:{...scope,roomId:otherRoom}})).json();
  assert.equal(other.testBalancePoints,'0');
  assert.equal(f.count('dp_tnk_dashboard_test_receipts'),0);
  assert.deepEqual(countFinancial(f),[0,0,0]);
  f.sql.close();
});

test('dashboard tests authenticate, deduplicate and detect changes without enrolling a member or touching financial tables', async () => {
  const f = fixture(), options = {diagnostic: true};
  f.env.DP_TNK_MODE = 'off'; delete f.env.DP_TNK_APPROVED;
  for (const [index, token] of ['dp_qa_tnk_dashboard', 'dp_' + '0'.repeat(32)].entries()) {
    const fields = {seq_id: 'TNK-test:' + index};
    const params = f.parameters(token, fields);
    const responses = await Promise.all(Array.from({length: 3}, () => f.callback(params, options)));
    assert.deepEqual(responses.map(response => response.status), [200, 200, 200]);
    const bodies = await Promise.all(responses.map(response => response.json()));
    assert.equal(bodies.every(body => body.status === 'TEST_RECEIVED'), true);
    assert.equal(bodies.filter(body => !body.duplicate).length, 1);
    assert.equal((await f.callback(f.parameters(token, {...fields, pay_pnt: '126'}), options)).status, 409);
    assert.equal((await f.callback(params)).status, 403);
  }
  assert.equal(f.count('dp_tnk_dashboard_test_receipts'), 2);
  assert.equal(f.count('dp_tnk_participants'), 0);
  assert.deepEqual(countFinancial(f), [0, 0, 0]);
  f.sql.close();
});

test('valid enrolled member, foreign host, wrong secret or signature, invalid amount and oversized requests cannot enter dashboard test receipts', async () => {
  const f = fixture(), {participantToken} = await launch(f), valid = f.parameters('dp_qa_tnk_dashboard');
  const diagnostic = {diagnostic: true};
  assert.equal((await f.callback(f.parameters(participantToken), diagnostic)).status, 403);
  assert.equal((await f.callback(valid, {...diagnostic, origin: 'https://invalid.example'})).status, 404);
  assert.equal((await f.callback(valid, {...diagnostic, secret: 'c'.repeat(64)})).status, 404);
  assert.equal((await f.callback(valid, {...diagnostic, query: '?fake=1'})).status, 404);
  const badCheck = new URLSearchParams(valid); badCheck.set('md_chk', '0'.repeat(32));
  assert.equal((await f.callback(badCheck, diagnostic)).status, 403);
  assert.equal((await f.callback(f.parameters('dp_qa_tnk_dashboard', {pay_pnt:'-1'}), diagnostic)).status, 400);
  assert.equal((await f.callback(valid, {...diagnostic, bytes: 'a'.repeat(16385)})).status, 413);
  assert.equal(f.count('dp_tnk_dashboard_test_receipts'), 0);
  assert.deepEqual(countFinancial(f), [0, 0, 0]);
  f.sql.exec('DROP TABLE dp_tnk_dashboard_test_receipts');
  assert.equal((await f.callback(valid, diagnostic)).status, 503);
  assert.deepEqual(countFinancial(f), [0, 0, 0]);
  f.sql.close();
});

test('observed dashboard payload with one point, integral decimal won, pay_cnt and no action is idempotent and differs from action zero', async () => {
  const f = fixture();
  const params = f.parameters('dp_qa_tnk_dashboard', {seq_id: 'observed-format', pay_pnt: '1', pay_amt: '1.0', pay_cnt: '1'});
  params.delete('actn_id');
  const opts = {diagnostic: true};
  const received = await f.callback(params, opts);
  assert.equal(received.status, 200);
  assert.equal((await received.json()).duplicate, false);
  params.set('pay_amt', '1');
  const duplicate = await f.callback(params, opts);
  assert.equal(duplicate.status, 200);
  assert.equal((await duplicate.json()).duplicate, true);
  params.set('pay_amt', '1.0001');
  assert.equal((await f.callback(params, opts)).status, 400);
  params.set('pay_amt', '1.00');
  params.set('actn_id', '0');
  assert.equal((await f.callback(params, opts)).status, 409);
  params.set('actn_id', '9');
  assert.equal((await f.callback(params, opts)).status, 400);
  assert.equal(f.count('dp_tnk_dashboard_test_receipts'), 1);
  assert.deepEqual(countFinancial(f), [0, 0, 0]);
  f.sql.close();
});

test('live integral decimal won preserves exact long precision while missing actions and nonintegral amounts cannot credit', async () => {
  const f = fixture(), {participantToken} = await launch(f);
  const params = f.parameters(participantToken, {pay_amt: '9223372036854775807.0'});
  params.delete('actn_id');
  assert.equal((await f.callback(params)).status, 400);
  params.set('actn_id', '4'); params.set('pay_amt', '1.02');
  assert.equal((await f.callback(params)).status, 400);
  assert.deepEqual(countFinancial(f), [0, 0, 0]);
  params.set('pay_amt', '9223372036854775807.0');
  assert.equal((await f.callback(params)).status, 200);
  params.set('pay_amt', '9223372036854775807');
  const replay = await f.callback(params);
  assert.equal(replay.status, 200);
  assert.equal((await replay.json()).duplicate, true);
  assert.equal(f.sql.prepare('SELECT publisher_won FROM dp_tnk_receipts').get().publisher_won, '9223372036854775807');
  assert.deepEqual(countFinancial(f), [1, 1, 1]);
  f.sql.close();
});

test('all required configuration gates are necessary, default OFF reads actual zero and never enrolls a member', async () => {
  const f = fixture();
  for (const key of ['DP_TNK_MODE', 'DP_TNK_APPROVED', 'DP_TNK_POLICY_VERSION', 'DP_TNK_APP_ID', 'DP_TNK_APP_KEY', 'DP_TNK_CALLBACK_SECRET', 'DB']) {
    const env = {...f.env}; delete env[key];
    assert.equal(tnkReadiness(env).available, false, key);
    const status = await f.guardian('status', {env});
    assert.equal(status.status, 200);
    assert.deepEqual([(await status.json()).balancePoints, (await f.guardian('launch', {env})).status], ['0', 503]);
  }
  assert.ok(f.state.calls > 0);
  assert.equal(f.count('dp_tnk_participants'), 0);
  const ready = JSON.stringify(tnkReadiness(f.env));
  assert.equal(ready.includes(f.env.DP_TNK_APP_KEY), false);
  assert.equal(ready.includes(f.env.DP_TNK_CALLBACK_SECRET), false);
  assert.equal(ready.includes(f.env.DP_TNK_APP_ID), false);
  f.sql.close();
});

test('turning off ads preserves earned balances and storage failures cannot masquerade as zero', async () => {
  const f = fixture(), {participantToken} = await launch(f);
  assert.equal((await f.callback(f.parameters(participantToken))).status, 200);
  delete f.env.DP_TNK_APP_KEY;
  const status = await (await f.guardian()).json();
  assert.equal(status.available, false);
  assert.equal(status.status, 'WAITING_FOR_CONFIGURATION');
  assert.equal(status.balancePoints, '125');
  assert.equal(status.balanceStatus, 'AVAILABLE');
  assert.equal((await f.guardian('launch')).status, 503);
  f.sql.exec('DROP TABLE dp_tnk_point_ledger');
  const failed = await f.guardian();
  assert.equal(failed.status, 503);
  assert.equal(Object.hasOwn(await failed.json(), 'balancePoints'), false);
  f.sql.close();
});

test('pausing launches still drains authenticated delayed callbacks for enrolled participants', async () => {
  const f = fixture(), {participantToken} = await launch(f);
  f.env.DP_TNK_MODE = 'off';
  delete f.env.DP_TNK_APPROVED;
  assert.equal(tnkReadiness(f.env).available, false);
  assert.equal((await f.guardian('launch')).status, 503);
  assert.equal((await f.callback(f.parameters(participantToken))).status, 200);
  assert.equal((await (await f.guardian()).json()).balancePoints, '125');
  assert.deepEqual(countFinancial(f), [1, 1, 1]);
  delete f.env.DP_TNK_APP_KEY;
  assert.equal((await f.callback(f.parameters(participantToken, {seq_id: 'delayed-two'}))).status, 503);
  assert.deepEqual(countFinancial(f), [1, 1, 1]);
  f.sql.close();
});

test('guardian scope, persisted room identity, same origin and explicit consent are required', async () => {
  const f = fixture();
  assert.equal((await f.guardian('launch', {scope: {...scope, role: 'owner'}})).status, 403);
  assert.equal((await f.guardian('launch', {scope: {...scope, roomId: 'pair-' + '9'.repeat(32)}})).status, 403);
  assert.equal((await f.guardian('launch', {scope: {...scope, hospitalId: otherHospital}})).status, 403);
  assert.equal((await f.guardian('launch', {headers: {origin: 'https://untrusted.example'}})).status, 403);
  for (const body of ['{}', '{"consent":false}', '{"consent":true,"hospitalId":"attacker"}', 'not json'])
    assert.equal((await f.guardian('launch', {body})).status, 400);
  assert.equal((await f.guardian('launch', {headers: {'content-type': 'text/plain'}})).status, 415);
  assert.equal(f.count('dp_tnk_participants'), 0);
  f.sql.close();
});

test('repeated and simultaneous launches keep one opaque token; destination sends no member or health data', async () => {
  const f = fixture();
  const outputs = await Promise.all(Array.from({length: 8}, () => launch(f)));
  assert.equal(new Set(outputs.map(value => value.participantToken)).size, 1);
  assert.equal(f.count('dp_tnk_participants'), 1);
  const {url, participantToken} = outputs[0];
  assert.match(participantToken, /^dp_[A-Za-z0-9_-]{32}$/);
  const target = new URL(url);
  assert.equal(target.origin, 'https://api3.tnkfactory.com');
  assert.equal(target.pathname, '/tnk/offerwall.web.main');
  assert.deepEqual([...target.searchParams.keys()].sort(), ['app_id', 'md_user_nm']);
  assert.equal(target.searchParams.get('md_user_nm'), participantToken);
  assert.equal(url.includes(roomId), false);
  assert.equal(url.includes(hospital), false);
  const row = f.sql.prepare('SELECT hospital_id,clinic,policy_version FROM dp_tnk_participants').get();
  assert.deepEqual({...row}, {hospital_id: hospital, clinic, policy_version: TNK_POLICY_VERSION});
  f.sql.close();
});

test('callback needs both private path authentication and TNK MD5; no response leaks credentials', async () => {
  const f = fixture(), {participantToken} = await launch(f), params = f.parameters(participantToken);
  const wrongPath = await f.callback(params, {secret: 'b'.repeat(64)});
  assert.equal(wrongPath.status, 404);
  params.set('md_chk', '0'.repeat(32));
  const wrongCheck = await f.callback(params);
  assert.equal(wrongCheck.status, 403);
  const body = await wrongCheck.text();
  for (const privateValue of [participantToken, f.env.DP_TNK_APP_KEY, f.env.DP_TNK_CALLBACK_SECRET]) assert.equal(body.includes(privateValue), false);
  assert.deepEqual(countFinancial(f), [0, 0, 0]);
  f.sql.close();
});

test('valid callback credits the exact advertised points and freezes hospital source attribution pending agreement', async () => {
  const f = fixture(), {participantToken} = await launch(f), params = f.parameters(participantToken);
  params.set('hospital_id', otherHospital); // Provider extras never override server attribution.
  const response = await f.callback(params);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {ok: true, provider: 'tnk', status: 'CREDITED', duplicate: false});
  assert.deepEqual(countFinancial(f), [1, 1, 1]);
  const receipt = f.sql.prepare('SELECT seq_id,publisher_won,advertised_points,paid_at_ms FROM dp_tnk_receipts').get();
  assert.deepEqual({...receipt}, {seq_id: 'reward:2026/12+07=1', publisher_won: '1000', advertised_points: '125', paid_at_ms: '1796626800000'});
  const attribution = f.sql.prepare('SELECT hospital_id,state,publisher_won FROM dp_tnk_hospital_attribution_pending').get();
  assert.deepEqual({...attribution}, {hospital_id: hospital, state: 'PENDING_AGREEMENT', publisher_won: '1000'});
  const status = await (await f.guardian()).json();
  assert.equal(status.balancePoints, '125');
  assert.equal(status.cashWithdrawalEnabled, false);
  f.sql.close();
});

test('simultaneous delivery and replay credit once, while conflicting money, campaign or participant never change the ledger', async () => {
  const f = fixture(), {participantToken} = await launch(f), params = f.parameters(participantToken);
  const responses = await Promise.all(Array.from({length: 12}, () => f.callback(params)));
  assert.deepEqual(responses.map(response => response.status), Array(12).fill(200));
  const bodies = await Promise.all(responses.map(response => response.json()));
  assert.equal(bodies.filter(body => body.duplicate === false).length, 1);
  const other = await (await f.guardian('launch', {scope: {...scope, roomId: otherRoom}})).json();
  for (const changed of [{pay_amt: '1001'}, {pay_pnt: '126'}, {app_id: '999'}, {pay_dt: '1796626800001'}, {md_user_nm: other.participantToken}]) {
    assert.equal((await f.callback(f.parameters(participantToken, changed))).status, 409);
  }
  assert.deepEqual(countFinancial(f), [1, 1, 1]);
  assert.equal((await (await f.guardian()).json()).balancePoints, '125');
  f.sql.close();
});

test('inactive identities cannot launch or create credits; previously committed identical replay still acknowledges', async () => {
  const f = fixture(), {participantToken} = await launch(f);
  f.sql.prepare('UPDATE dp_tnk_participants SET active=0').run();
  assert.equal((await f.guardian('launch')).status, 403);
  assert.equal((await f.callback(f.parameters(participantToken))).status, 403);
  assert.deepEqual(countFinancial(f), [0, 0, 0]);
  f.sql.prepare('UPDATE dp_tnk_participants SET active=1').run();
  assert.equal((await f.callback(f.parameters(participantToken))).status, 200);
  f.sql.prepare('UPDATE dp_tnk_participants SET active=0').run();
  assert.equal((await f.callback(f.parameters(participantToken))).status, 200);
  assert.equal((await f.callback(f.parameters(participantToken, {seq_id: 'next'}))).status, 403);
  assert.deepEqual(countFinancial(f), [1, 1, 1]);
  f.sql.close();
});

test('database failures at points and attribution roll back the entire batch; retry commits once', async () => {
  for (const step of [1, 2]) {
    const f = fixture(), {participantToken} = await launch(f), params = f.parameters(participantToken);
    f.state.failBatchAt = step;
    assert.equal((await f.callback(params)).status, 503);
    assert.deepEqual(countFinancial(f), [0, 0, 0]);
    f.state.failBatchAt = -1;
    assert.equal((await f.callback(params)).status, 200);
    assert.deepEqual(countFinancial(f), [1, 1, 1]);
    f.sql.close();
  }
});

test('decimal, negative, overflow, repeated or missing required fields fail before durable writes', async () => {
  const f = fixture(), {participantToken} = await launch(f);
  for (const changes of [{pay_amt: '1.5'}, {pay_pnt: '-1'}, {pay_pnt: '9223372036854775808'}, {app_id: '0'}, {pay_dt: '0'}, {actn_id: '9'}])
    assert.equal((await f.callback(f.parameters(participantToken, changes))).status, 400);
  for (const field of ['seq_id', 'md_user_nm', 'md_chk', 'pay_pnt', 'pay_amt', 'app_id', 'pay_dt', 'app_nm', 'actn_id']) {
    const missing = f.parameters(participantToken); missing.delete(field);
    assert.equal((await f.callback(missing)).status, 400, field + ' required');
    const repeated = f.parameters(participantToken); repeated.append(field, repeated.get(field));
    assert.equal((await f.callback(repeated)).status, 400, field + ' unique');
  }
  assert.deepEqual(countFinancial(f), [0, 0, 0]);
  f.sql.close();
});

test('UTF-8 byte limits apply to streamed bodies even with a false short length; malformed encodings fail closed', async () => {
  const f = fixture(), {participantToken} = await launch(f), params = f.parameters(participantToken);
  const bytes = new TextEncoder().encode('한'.repeat(6000));
  const stream = new ReadableStream({start(controller) { controller.enqueue(bytes.slice(0, 8000)); controller.enqueue(bytes.slice(8000)); controller.close(); }});
  assert.equal((await f.callback(params, {bytes: stream, duplex: true, headers: {'content-length': '1'}})).status, 413);
  assert.equal((await f.callback(params, {bytes: new Uint8Array([255, 255])})).status, 400);
  assert.equal((await f.callback(params, {bytes: params.toString() + '&bad=%QZ'})).status, 400);
  assert.equal((await f.callback(params, {method: 'GET'})).status, 405);
  assert.equal((await f.callback(params, {headers: {'content-type': 'application/json'}})).status, 415);
  assert.equal((await f.callback(params, {query: '?leak=value'})).status, 404);
  assert.deepEqual(countFinancial(f), [0, 0, 0]);
  f.sql.close();
});

test('large integer amounts and balances remain exact beyond Number and SQLite SUM precision', async () => {
  const f = fixture(), {participantToken} = await launch(f), points = '9223372036854775807';
  for (const seq_id of ['large-1', 'large-2']) {
    assert.equal((await f.callback(f.parameters(participantToken, {seq_id, pay_pnt: points, pay_amt: points}))).status, 200);
  }
  assert.equal((await (await f.guardian()).json()).balancePoints, '18446744073709551614');
  assert.deepEqual(countFinancial(f), [2, 2, 2]);
  f.sql.close();
});

test('idempotency is scoped to placement and balance aggregates the same guardian across placements', async () => {
  const f = fixture(), first = await launch(f);
  assert.equal((await f.callback(f.parameters(first.participantToken))).status, 200);
  f.env.DP_TNK_APP_ID = 'synthetic-placement-two';
  const second = await launch(f);
  assert.notEqual(first.participantToken, second.participantToken);
  assert.equal((await f.callback(f.parameters(second.participantToken))).status, 200);
  assert.deepEqual(countFinancial(f), [2, 2, 2]);
  assert.equal((await (await f.guardian()).json()).balancePoints, '250');
  f.sql.close();
});

test('issued UUID App IDs round-trip verbatim to TNK and fit the deployed 32-character SQL namespace without aliasing existing keys', async () => {
  const f = fixture(), uuid = 'FA123456-0011-2233-4455-66778899aabb';
  for (const invalid of ['x'.repeat(33), 'FA123456-0011-2233-4455-66778899aabZ', '~abc', uuid + '0']) {
    assert.equal(tnkReadiness({...f.env, DP_TNK_APP_ID: invalid}).available, false);
  }
  f.env.DP_TNK_APP_ID = uuid;
  const u = await launch(f);
  assert.equal(new URL(u.url).searchParams.get('app_id'), uuid);
  assert.equal((await f.callback(f.parameters(u.participantToken))).status, 200);
  const key = f.sql.prepare('SELECT placement FROM dp_tnk_participants').get().placement;
  assert.match(key, /^~[A-Za-z0-9_-]{22}$/);
  assert.equal(Buffer.from(key.slice(1), 'base64url').toString('hex'), uuid.replaceAll('-', '').toLowerCase());
  f.env.DP_TNK_APP_ID = uuid.toLowerCase();
  assert.equal((await launch(f)).participantToken, u.participantToken);
  f.env.DP_TNK_APP_ID = uuid.replaceAll('-', '').toLowerCase();
  const compact = await launch(f);
  assert.notEqual(compact.participantToken, u.participantToken);
  assert.equal((await f.callback(f.parameters(compact.participantToken))).status, 200);
  assert.deepEqual(countFinancial(f), [2, 2, 2]);
  f.sql.close();
});

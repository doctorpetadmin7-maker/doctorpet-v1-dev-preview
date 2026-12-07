// TNK WEB integration. Configuration is OFF unless every launch gate is met.
// The official MD5 binds only member + sequence; a separate private callback
// secret authenticates HTTPS ingress. Never log callback URLs or request bodies.
export const TNK_POLICY_VERSION = 'tnk-web-20261207-v1';
const ORIGIN = 'https://doctorpet-clinic-pair-trial.suppoess77.chatgpt.site';
const CALLBACK_PREFIX = '/api/rewards/tnk/callback/';
const TEST_CALLBACK_PREFIX = '/api/rewards/tnk/callback-test/';
const PILOT_HEADER = 'X-DrPet-TNK-Pilot';
const PILOT_CAMPAIGN = 'Tnk Reward Test (Web)';
const dashboardIdentity = 'dp_qa_tnk_dashboard';
const previewIdentity = 'dp_00000000000000000000000000000000';
const diagnosticIdentity = token => token === dashboardIdentity || token === previewIdentity;
const MAX_BODY_BYTES = 16384;
const LONG_MAX = 9223372036854775807n;
const tokenPattern = /^dp_[A-Za-z0-9_-]{32}$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const encode = value => new TextEncoder().encode(value);
const hex = bytes => Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
const json = (status, value) => new Response(JSON.stringify(value), {status, headers: {
  'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store',
  'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer'
}});
const failure = (status, code) => json(status, {ok: false, provider: 'tnk', status: code});

// Dashboard App IDs may be UUID-formatted, even though the WEB guide lists
// string(32). The vendor receives the exact issued ID. For the already-deployed
// 32-character *internal* placement column, UUID bytes are encoded losslessly
// under '~', a prefix impossible for existing (unmodified) placement keys.
function placementKey(appId) {
  if (typeof appId !== 'string') return null;
  if (/^[A-Za-z0-9_-]{1,32}$/.test(appId)) return appId;
  if (!uuidPattern.test(appId)) return null;
  const bytes = appId.replaceAll('-', '').match(/../g).map(pair => parseInt(pair, 16));
  return '~' + btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function callbackConfigured(env) {
  return env.DP_TNK_POLICY_VERSION === TNK_POLICY_VERSION
    && placementKey(env.DP_TNK_APP_ID) !== null
    && typeof env.DP_TNK_APP_KEY === 'string' && /^[\x21-\x7e]{16,256}$/.test(env.DP_TNK_APP_KEY)
    && typeof env.DP_TNK_CALLBACK_SECRET === 'string' && /^[0-9a-f]{64}$/.test(env.DP_TNK_CALLBACK_SECRET)
    && typeof env.DB?.prepare === 'function' && typeof env.DB?.batch === 'function';
}

export function tnkReadiness(env = {}) {
  const available = env.DP_TNK_MODE === 'live' && env.DP_TNK_APPROVED === 'on' && callbackConfigured(env);
  return {available, provider: 'tnk', status: available ? 'READY' : 'WAITING_FOR_CONFIGURATION',
    policyVersion: TNK_POLICY_VERSION, pointUnit: '포인트', cashWithdrawalEnabled: false,
    hospitalSettlementStatus: 'PENDING_AGREEMENT'};
}

// Constant-work comparison once the public, fixed lengths have been validated.
function equalFixed(a, b) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}

function pilotInvitation(request, env, now) {
  const supplied = request.headers.get(PILOT_HEADER);
  const expected = env.DP_TNK_PILOT_TOKEN;
  const until = Number(env.DP_TNK_PILOT_UNTIL);
  return env.DP_TNK_MODE !== 'live' && env.DP_TNK_APPROVED !== 'on' && callbackConfigured(env)
    && /^[0-9a-f]{64}$/.test(supplied || '') && /^[0-9a-f]{64}$/.test(expected || '') && equalFixed(supplied, expected)
    && Number.isSafeInteger(until) && until > now && until - now <= 86400000;
}

async function readLimited(request, maxBytes = MAX_BODY_BYTES) {
  const declared = request.headers.get('content-length');
  if (declared && (!/^\d+$/.test(declared) || Number(declared) > maxBytes)) throw {status: 413};
  if (!request.body) throw {status: 400};
  const reader = request.body.getReader();
  const parts = [];
  let size = 0;
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) { await reader.cancel(); throw {status: 413}; }
      parts.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) { bytes.set(part, offset); offset += part.byteLength; }
  try { return new TextDecoder('utf-8', {fatal: true}).decode(bytes); }
  catch { throw {status: 400}; }
}

function validScope(scope) {
  return scope?.role === 'guardian' && /^\d{18}$/.test(scope.clinic || '')
    && uuidPattern.test(scope.hospitalId || '') && /^pair-[0-9a-f]{32}$/.test(scope.roomId || '');
}

function participantToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  const token = 'dp_' + btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_');
  return diagnosticIdentity(token) ? participantToken() : token;
}

async function balanceFor(db, roomId, pilot = false) {
  // Each stored amount is an exact decimal integer string. SQL SUM and Number
  // can overflow; page an immutable ledger snapshot and add with BigInt.
  const ledger = pilot ? 'dp_tnk_pilot_points' : 'dp_tnk_point_ledger';
  const head = await db.prepare('SELECT COALESCE(MAX(id),0) AS last_id FROM ' + ledger + ' WHERE room_id=?').bind(roomId).first();
  const last = head?.last_id || 0;
  let cursor = 0, balance = 0n;
  while (cursor < last) {
    const page = await db.prepare('SELECT id,points FROM ' + ledger + ' WHERE room_id=? AND id>? AND id<=? ORDER BY id LIMIT 500').bind(roomId, cursor, last).all();
    if (!page?.results?.length) break;
    for (const entry of page.results) balance += BigInt(entry.points);
    cursor = page.results.at(-1).id;
  }
  return balance.toString();
}

function offerwallResponse(appId, token, metadata) {
  const launch = new URL('https://api3.tnkfactory.com/tnk/offerwall.web.main');
  launch.searchParams.set('app_id', appId);
  launch.searchParams.set('md_user_nm', token);
  return json(200, {...metadata, url: launch.href, participantToken: token});
}

function pilotRoomMatches(row, scope, placement) {
  return row && row.room_id === scope.roomId && row.hospital_id === scope.hospitalId
    && row.clinic === scope.clinic && row.placement === placement;
}

async function claimPilot(db, scope, request, env) {
  const now = Date.now();
  if (!pilotInvitation(request, env, now)) return failure(403, 'PILOT_INVITATION_UNAVAILABLE');
  const placement = placementKey(env.DP_TNK_APP_ID), token = participantToken();
  // The one permitted slot is a database constraint. Simultaneous first
  // launches cannot enroll two rooms, including across issued invitations.
  await db.prepare(`INSERT INTO dp_tnk_pilot_room
    (slot,placement,room_id,clinic,hospital_id,token,consent_at_ms)
    SELECT 1,?,id,clinic,hospital_id,?,? FROM dp_guardian_guest_rooms
    WHERE id=? AND clinic=? AND hospital_id=?
    AND NOT EXISTS (SELECT 1 FROM dp_tnk_participants WHERE placement=? AND token=?)
    ON CONFLICT(slot) DO NOTHING`)
    .bind(placement, token, now, scope.roomId, scope.clinic, scope.hospitalId, placement, token).run();
  const row = await db.prepare('SELECT placement,room_id,clinic,hospital_id,token FROM dp_tnk_pilot_room WHERE slot=1').first();
  if (!pilotRoomMatches(row, scope, placement) || !tokenPattern.test(row.token)) return failure(403, 'PILOT_INVITATION_UNAVAILABLE');
  return offerwallResponse(env.DP_TNK_APP_ID, row.token, {provider:'tnk', mode:'TEST_PILOT', status:'TEST_PILOT', cashWithdrawalEnabled:false});
}

export async function handleGuardianTnkRewards({request, db, env = {}, scope}) {
  const url = new URL(request.url);
  const statusRoute = url.pathname === '/api/rewards/status';
  const launchRoute = url.pathname === '/api/rewards/launch';
  if (!statusRoute && !launchRoute) return failure(404, 'NOT_FOUND');
  if (request.method !== (statusRoute ? 'GET' : 'POST')) return failure(405, 'METHOD_NOT_ALLOWED');
  if (!validScope(scope)) return failure(403, 'GUARDIAN_REQUIRED');
  const origin = request.headers.get('origin');
  if (url.origin !== ORIGIN || origin && origin !== ORIGIN || launchRoute && origin !== ORIGIN
      || request.headers.get('sec-fetch-site') === 'cross-site') return failure(403, 'ORIGIN_DENIED');
  const ready = tnkReadiness(env);
  const hasPilotHeader = request.headers.has(PILOT_HEADER);
  const invited = hasPilotHeader && pilotInvitation(request, env, Date.now());
  // Turning off new ads must never hide earned points. Only launch is gated;
  // authenticated status continues reading the durable ledger while disabled.
  if (launchRoute && hasPilotHeader && !invited) return failure(403, 'PILOT_INVITATION_UNAVAILABLE');
  if (!ready.available && !invited && launchRoute) return json(503, {...ready, ok: false});
  try {
    if (typeof db?.prepare !== 'function' || typeof db?.batch !== 'function') return failure(503, 'STORAGE_UNAVAILABLE');
    const room = await db.prepare('SELECT id FROM dp_guardian_guest_rooms WHERE id=? AND clinic=? AND hospital_id=?').bind(scope.roomId, scope.clinic, scope.hospitalId).first();
    if (!room) return failure(403, 'GUARDIAN_REQUIRED');
    if (statusRoute) {
      const [balancePoints, testBalancePoints] = await Promise.all([balanceFor(db, scope.roomId), balanceFor(db, scope.roomId, true)]);
      let pilotAvailable = false;
      if (invited) {
        const row = await db.prepare('SELECT placement,room_id,clinic,hospital_id FROM dp_tnk_pilot_room WHERE slot=1').first();
        pilotAvailable = !row || pilotRoomMatches(row, scope, placementKey(env.DP_TNK_APP_ID));
      }
      return json(200, {...ready, balancePoints, balanceStatus:'AVAILABLE', pilotAvailable, testBalancePoints});
    }
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return failure(415, 'JSON_REQUIRED');
    let body;
    try { body = JSON.parse(await readLimited(request, 2048)); }
    catch (error) { return failure(error?.status === 413 ? 413 : 400, 'INVALID_REQUEST'); }
    if (!body || Array.isArray(body) || body.consent !== true || Object.keys(body).some(key => key !== 'consent')) return failure(400, 'CONSENT_REQUIRED');
    if (invited) return await claimPilot(db, scope, request, env);
    const token = participantToken(), placement = placementKey(env.DP_TNK_APP_ID);
    await db.prepare(`INSERT INTO dp_tnk_participants
      (placement,token,room_id,clinic,hospital_id,policy_version,consent_at_ms,active)
      SELECT ?,?,id,clinic,hospital_id,?,?,1 FROM dp_guardian_guest_rooms WHERE id=? AND clinic=? AND hospital_id=?
      AND NOT EXISTS (SELECT 1 FROM dp_tnk_pilot_room WHERE placement=? AND token=?)
      ON CONFLICT(placement,room_id) DO NOTHING`)
      .bind(placement, token, TNK_POLICY_VERSION, Date.now(), scope.roomId, scope.clinic, scope.hospitalId, placement, token).run();
    const participant = await db.prepare('SELECT token,clinic,hospital_id,policy_version,active FROM dp_tnk_participants WHERE placement=? AND room_id=?').bind(placement, scope.roomId).first();
    if (!participant || participant.active !== 1) return failure(403, 'PARTICIPATION_INACTIVE');
    if (participant.clinic !== scope.clinic || participant.hospital_id !== scope.hospitalId || participant.policy_version !== TNK_POLICY_VERSION || !tokenPattern.test(participant.token)) return failure(409, 'PARTICIPATION_CONFLICT');
    return offerwallResponse(env.DP_TNK_APP_ID, participant.token, ready);
  } catch { return failure(503, 'STORAGE_UNAVAILABLE'); }
}

async function parsePostback(body, appKey, dashboardTest) {
  if (/%(?![0-9a-f]{2})/i.test(body)) throw {status: 400};
  const params = new URLSearchParams(body);
  const field = (name, max) => {
    const values = params.getAll(name);
    if (values.length !== 1 || !values[0] || values[0].length > max || /[\x00-\x1f\x7f\ufffd]/.test(values[0])) throw {status: 400};
    return values[0];
  };
  const token = field('md_user_nm', 256), sequence = field('seq_id', 50), check = field('md_chk', 32);
  if (!dashboardTest && diagnosticIdentity(token)) throw {status: 403};
  if ((!diagnosticIdentity(token) && !tokenPattern.test(token)) || !/^[\x21-\x7e]{1,50}$/.test(sequence) || !/^[0-9a-f]{32}$/i.test(check)) throw {status: 400};
  // Cloudflare Workers supports MD5 in WebCrypto for legacy protocols.
  // https://developers.cloudflare.com/workers/runtime-apis/web-crypto/
  const expected = hex(await crypto.subtle.digest('MD5', encode(appKey + token + sequence)));
  if (!equalFixed(expected, check.toLowerCase())) throw {status: 403};
  const integer = (name, positive = false) => {
    // The dashboard sends integral won as "1.0". Only zero fractional
    // digits are equivalent to an integer. Never round payable amounts.
    const raw = field(name, name === 'pay_amt' ? MAX_BODY_BYTES : 19);
    const match = (name === 'pay_amt' ? /^(\d{1,19})(?:\.0+)?$/ : /^(\d{1,19})$/).exec(raw);
    if (!match) throw {status: 400};
    const text = match[1];
    const number = BigInt(text);
    if (number > LONG_MAX || positive && number === 0n) throw {status: 400};
    return number.toString();
  };
  const points = integer('pay_pnt'), amount = integer('pay_amt'), campaign = integer('app_id', true), paidAt = integer('pay_dt', true);
  const campaignName = field('app_nm', 120);
  const action = dashboardTest && !params.has('actn_id') ? null : field('actn_id', 1);
  if (action !== null && !/^[01245]$/.test(action)) throw {status: 400};
  const fingerprint = hex(await crypto.subtle.digest('SHA-256', encode(JSON.stringify([token, sequence, points, amount, campaign, paidAt, campaignName, action]))));
  return {token, sequence, points, amount, campaign, paidAt, campaignName, action: action === null ? null : Number(action), fingerprint};
}

const INSERT_RECEIPT = `INSERT INTO dp_tnk_receipts
  (provider,placement,seq_id,participant_token,room_id,clinic,hospital_id,policy_version,campaign_id,publisher_won,advertised_points,paid_at_ms,campaign_name,action_id,payload_fingerprint,received_at_ms,state)
  SELECT 'tnk',placement,?,token,room_id,clinic,hospital_id,policy_version,?,?,?,?,?,?,?,?,'CREDITED'
  FROM dp_tnk_participants WHERE placement=? AND token=? AND active=1
  ON CONFLICT(provider,placement,seq_id) DO NOTHING`;
const INSERT_POINTS = `INSERT INTO dp_tnk_point_ledger
  (provider,placement,seq_id,room_id,points,created_at_ms)
  SELECT provider,placement,seq_id,room_id,advertised_points,received_at_ms FROM dp_tnk_receipts
  WHERE provider='tnk' AND placement=? AND seq_id=? AND payload_fingerprint=?
  ON CONFLICT(provider,placement,seq_id) DO NOTHING`;
const INSERT_ATTRIBUTION = `INSERT INTO dp_tnk_hospital_attribution_pending
  (provider,placement,seq_id,hospital_id,clinic,publisher_won,policy_version,state,created_at_ms)
  SELECT provider,placement,seq_id,hospital_id,clinic,publisher_won,policy_version,'PENDING_AGREEMENT',received_at_ms FROM dp_tnk_receipts
  WHERE provider='tnk' AND placement=? AND seq_id=? AND payload_fingerprint=?
  ON CONFLICT(provider,placement,seq_id) DO NOTHING`;

async function recordDashboardTest(db, placement, receipt) {
  const inserted = await db.prepare(`INSERT INTO dp_tnk_dashboard_test_receipts
    (placement,seq_id,payload_fingerprint,received_at_ms) VALUES (?,?,?,?)
    ON CONFLICT(placement,seq_id) DO NOTHING`)
    .bind(placement, receipt.sequence, receipt.fingerprint, Date.now()).run();
  if (inserted?.success !== true) return failure(503, 'STORAGE_UNAVAILABLE');
  const duplicate = inserted.meta?.changes === 0;
  if (duplicate) {
    const prior = await db.prepare('SELECT payload_fingerprint FROM dp_tnk_dashboard_test_receipts WHERE placement=? AND seq_id=?')
      .bind(placement, receipt.sequence).first();
    if (!prior) return failure(503, 'STORAGE_UNAVAILABLE');
    if (prior.payload_fingerprint !== receipt.fingerprint) return failure(409, 'TRANSACTION_CONFLICT');
  }
  return json(200, {ok: true, provider: 'tnk', status: 'TEST_RECEIVED', duplicate});
}

async function recordPilotPoints(db, placement, receipt) {
  if (receipt.campaignName.trim().normalize('NFC') !== PILOT_CAMPAIGN) return failure(403, 'PILOT_CAMPAIGN_REQUIRED');
  // This single row is the immutable test receipt and the test balance entry.
  // Provider retries can arrive after the invitation for new launches expires.
  const inserted = await db.prepare(`INSERT INTO dp_tnk_pilot_points
    (placement,seq_id,room_id,points,campaign_id,payload_fingerprint,received_at_ms)
    SELECT placement,?,room_id,?,?,?,? FROM dp_tnk_pilot_room WHERE slot=1 AND placement=? AND token=?
    ON CONFLICT(placement,seq_id) DO NOTHING`)
    .bind(receipt.sequence, receipt.points, receipt.campaign, receipt.fingerprint, Date.now(), placement, receipt.token).run();
  if (inserted?.success !== true) return failure(503, 'STORAGE_UNAVAILABLE');
  const duplicate = inserted.meta?.changes === 0;
  if (duplicate) {
    const existing = await db.prepare(`SELECT p.payload_fingerprint FROM dp_tnk_pilot_points p
      JOIN dp_tnk_pilot_room r ON r.placement=p.placement AND r.room_id=p.room_id
      WHERE p.placement=? AND p.seq_id=? AND r.token=?`).bind(placement, receipt.sequence, receipt.token).first();
    if (!existing) return failure(403, 'PILOT_PARTICIPANT_REQUIRED');
    if (existing.payload_fingerprint !== receipt.fingerprint) return failure(409, 'TRANSACTION_CONFLICT');
  }
  return json(200, {ok:true, provider:'tnk', status:'PILOT_TEST_CREDITED', duplicate});
}

export async function handleTnkCallback(request, env = {}) {
  const url = new URL(request.url);
  const dashboardTest = url.pathname.startsWith(TEST_CALLBACK_PREFIX);
  const prefix = dashboardTest ? TEST_CALLBACK_PREFIX : CALLBACK_PREFIX;
  if (url.origin !== ORIGIN || !url.pathname.startsWith(prefix)) return failure(404, 'NOT_FOUND');
  // Pausing new advertising must still accept earned, delayed callbacks for
  // already enrolled members. Retain callback credentials and policy on pause.
  if (!callbackConfigured(env)) return failure(503, 'WAITING_FOR_CONFIGURATION');
  const secret = url.pathname.slice(prefix.length);
  if (!/^[0-9a-f]{64}$/.test(secret) || !equalFixed(secret, env.DP_TNK_CALLBACK_SECRET) || url.search) return failure(404, 'NOT_FOUND');
  if (request.method !== 'POST') return failure(405, 'METHOD_NOT_ALLOWED');
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/x-www-form-urlencoded') return failure(415, 'FORM_REQUIRED');
  let receipt;
  try { receipt = await parsePostback(await readLimited(request), env.DP_TNK_APP_KEY, dashboardTest); }
  catch (error) { return failure([400,403,413].includes(error?.status) ? error.status : 503, 'CALLBACK_NOT_ACCEPTED'); }
  const db = env.DB, placement = placementKey(env.DP_TNK_APP_ID);
  try {
    if (dashboardTest) {
      if (diagnosticIdentity(receipt.token)) return await recordDashboardTest(db, placement, receipt);
      return await recordPilotPoints(db, placement, receipt);
    }
    // D1 batch is transactional. A failure rolls back receipt, points and source
    // attribution together. No cash allocation is authorized by this batch.
    const result = await db.batch([
      db.prepare(INSERT_RECEIPT).bind(receipt.sequence, receipt.campaign, receipt.amount, receipt.points, receipt.paidAt, receipt.campaignName, receipt.action, receipt.fingerprint, Date.now(), placement, receipt.token),
      db.prepare(INSERT_POINTS).bind(placement, receipt.sequence, receipt.fingerprint),
      db.prepare(INSERT_ATTRIBUTION).bind(placement, receipt.sequence, receipt.fingerprint)
    ]);
    if (!Array.isArray(result) || result.length !== 3 || result.some(row => row?.success === false)) return failure(503, 'STORAGE_UNAVAILABLE');
    const committed = await db.prepare(`SELECT r.payload_fingerprint,
      CASE WHEN l.room_id=r.room_id AND l.points=r.advertised_points
        AND a.hospital_id=r.hospital_id AND a.clinic=r.clinic AND a.publisher_won=r.publisher_won
        AND a.policy_version=r.policy_version THEN 1 ELSE 0 END AS complete
      FROM dp_tnk_receipts r LEFT JOIN dp_tnk_point_ledger l USING(provider,placement,seq_id)
      LEFT JOIN dp_tnk_hospital_attribution_pending a USING(provider,placement,seq_id)
      WHERE r.provider='tnk' AND r.placement=? AND r.seq_id=?`).bind(placement, receipt.sequence).first();
    if (!committed) return failure(403, 'PARTICIPATION_INACTIVE');
    if (committed.payload_fingerprint !== receipt.fingerprint) return failure(409, 'TRANSACTION_CONFLICT');
    if (committed.complete !== 1) return failure(503, 'STORAGE_UNAVAILABLE');
    return json(200, {ok: true, provider: 'tnk', status: 'CREDITED', duplicate: result[0]?.meta?.changes === 0});
  } catch { return failure(503, 'STORAGE_UNAVAILABLE'); }
}

// NAS substitutes these five query macros in the publisher's callback URL.
// No application key, user IP, ad name or personal identifier is needed here.
const appangCallbackOrigin = 'https://doctorpet-clinic-pair-trial.suppoess77.chatgpt.site';
const appangCallbackPrefix = '/api/rewards/appang/callback-test/';
const appangCallbackFields = new Set(['sid', 'ud', 'p', 'r', 'ai']);

function appangCallbackReply(status, code, duplicate) {
  return Response.json({ok: status === 200, provider: 'appang', status: code,
    ...(duplicate === undefined ? {} : {duplicate})}, {
    status, headers: {'cache-control': 'no-store', 'referrer-policy': 'no-referrer'}
  });
}

function appangCallbackAuthorized(pathname, expected) {
  const supplied = pathname.slice(appangCallbackPrefix.length);
  if (!pathname.startsWith(appangCallbackPrefix) || !/^[0-9a-f]{64}$/.test(supplied)
      || typeof expected !== 'string' || !/^[0-9a-f]{64}$/.test(expected)) return false;
  let difference = 0;
  for (let index = 0; index < 64; index++) difference |= supplied.charCodeAt(index) ^ expected.charCodeAt(index);
  return difference === 0;
}

function appangWholeAmount(raw) {
  // Accept exact whole amounts (including zero decimals) without ever rounding
  // a fractional amount or losing precision in JavaScript/SQLite numbers.
  if (!/^[0-9]{1,19}(?:\.0{1,12})?$/.test(raw)) return null;
  return raw.split('.')[0].replace(/^0+(?=[0-9])/, '');
}

function appangReadCallback(url) {
  if (url.search.length > 2048 || url.hash || /%(?![a-f0-9]{2})/i.test(url.search)) return null;
  const params = url.searchParams;
  if (params.size !== appangCallbackFields.size) return null;
  for (const key of appangCallbackFields) if (!params.has(key)) return null;
  const sequence = params.get('sid'), token = params.get('ud'), ad = params.get('ai');
  const identifier = /^[a-zA-Z0-9._:-]{1,128}$/;
  if (!identifier.test(sequence) || !identifier.test(ad) || !/^ap_[a-f0-9]{32}$/.test(token)) return null;
  const price = appangWholeAmount(params.get('p')), points = appangWholeAmount(params.get('r'));
  if (price === null || points === null) return null;
  return {sequence, token, ad, price, points};
}

// Keep every valid sequence, including alternate sequences for an ad that
// already paid. A later attempt to reuse any of these sequences cannot earn
// on a different ad. Both writes are one D1 transaction.
const appangInsertReceipt = `INSERT INTO dp_appang_pilot_receipts
  (seq_id, room_id, ad_id, publisher_won, points, received_at_ms)
  SELECT ?,room_id,?,?,?,? FROM dp_appang_pilot_room WHERE slot=1 AND token=?
  ON CONFLICT(seq_id) DO NOTHING`;
const appangInsertTestPoints = `INSERT INTO dp_appang_pilot_points
  (seq_id, room_id, ad_id, publisher_won, points, received_at_ms)
  SELECT r.seq_id,r.room_id,r.ad_id,r.publisher_won,r.points,r.received_at_ms
  FROM dp_appang_pilot_receipts r JOIN dp_appang_pilot_room p ON r.room_id=p.room_id
  WHERE p.slot=1 AND p.token=? AND r.seq_id=? AND r.ad_id=? AND r.publisher_won=? AND r.points=?
  ON CONFLICT DO NOTHING`;
const appangReadTestReceipt = `SELECT r.seq_id,r.ad_id,r.publisher_won,r.points,
  l.seq_id AS credited_sequence,l.publisher_won AS credited_price,l.points AS credited_points
  FROM dp_appang_pilot_room p
  LEFT JOIN dp_appang_pilot_receipts r ON r.room_id=p.room_id AND r.seq_id=?
  LEFT JOIN dp_appang_pilot_points l ON l.room_id=r.room_id AND l.ad_id=r.ad_id
  WHERE p.slot=1 AND p.token=?`;

export async function handleAppangCallback(request, env = {}) {
  const url = new URL(request.url);
  if (url.origin !== appangCallbackOrigin || !appangCallbackAuthorized(url.pathname, env.DP_APPANG_CALLBACK_SECRET))
    return appangCallbackReply(404, 'NOT_FOUND');
  if (request.method !== 'GET' && request.method !== 'POST') return appangCallbackReply(405, 'METHOD_NOT_ALLOWED');
  if (request.body !== null) return appangCallbackReply(400, 'QUERY_REQUIRED');
  const receipt = appangReadCallback(url);
  if (!receipt) return appangCallbackReply(400, 'INVALID_CALLBACK');
  try {
    const db = env.DB;
    const {sequence, token, ad, price, points} = receipt;
    const result = await db.batch([
      db.prepare(appangInsertReceipt).bind(sequence, ad, price, points, Date.now(), token),
      db.prepare(appangInsertTestPoints).bind(token, sequence, ad, price, points)
    ]);
    if (result.length !== 2 || result.some(part => !part?.success)) return appangCallbackReply(503, 'STORAGE_UNAVAILABLE');
    const row = await db.prepare(appangReadTestReceipt).bind(sequence, token).first();
    if (!row) return appangCallbackReply(403, 'TEST_PARTICIPANT_REQUIRED');
    if (!row.seq_id || row.ad_id !== ad || row.publisher_won !== price || row.points !== points)
      return appangCallbackReply(409, 'TRANSACTION_CONFLICT');
    if (!row.credited_sequence) return appangCallbackReply(503, 'STORAGE_UNAVAILABLE');
    if (row.credited_price !== price || row.credited_points !== points)
      return appangCallbackReply(409, 'ALREADY_CREDITED_WITH_DIFFERENT_AMOUNT');
    return appangCallbackReply(200, 'PILOT_TEST_CREDITED', result[1].meta.changes === 0);
  } catch {
    return appangCallbackReply(503, 'STORAGE_UNAVAILABLE');
  }
}

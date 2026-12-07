import {buildAppangTestUrl,createAppangParticipantId} from './appang-web.mjs';

const appangOrigin = 'https://doctorpet-clinic-pair-trial.suppoess77.chatgpt.site';
const appangPrivateHex = /^[a-f0-9]{64}$/;
const appangReply = (code,status,data={}) => Response.json({provider:'appang',mode:'TEST_ONLY',status,...data},{
  status:code,headers:{'cache-control':'private, no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff'},
});

function appangInvited(request,env) {
  const invite = request.headers.get('X-DrPet-Appang-Pilot') || '';
  const expected = env.DP_APPANG_PILOT_TOKEN || '', until = Number(env.DP_APPANG_PILOT_UNTIL), now = Date.now();
  if (!appangPrivateHex.test(invite) || !appangPrivateHex.test(expected) || !Number.isSafeInteger(until) ||
      until <= now || until-now > 86_400_000) return false;
  let difference = 0;
  for (let i=0;i<64;i++) difference |= invite.charCodeAt(i) ^ expected.charCodeAt(i);
  return difference === 0;
}

export async function handleGuardianAppangPilot({request,db,env={},scope,smallJson}) {
  const url = new URL(request.url), status = url.pathname === '/api/rewards/appang/status';
  if ((!status && url.pathname !== '/api/rewards/appang/launch') || url.search) return appangReply(404,'NOT_FOUND');
  if (request.method !== (status ? 'GET' : 'POST')) return appangReply(405,'METHOD_NOT_ALLOWED');
  const origin = request.headers.get('origin');
  if (url.origin !== appangOrigin || (origin && origin !== appangOrigin) || (!status && origin !== appangOrigin) ||
      request.headers.get('sec-fetch-site') === 'cross-site' || scope?.role !== 'guardian') return appangReply(403,'ACCESS_DENIED');
  if (!appangInvited(request,env)) return appangReply(403,'PILOT_INVITATION_UNAVAILABLE');
  if (typeof env.DP_APPANG_APP_KEY !== 'string' || [...env.DP_APPANG_APP_KEY].length !== 32 ||
      /[\p{C}\s]/u.test(env.DP_APPANG_APP_KEY) || !appangPrivateHex.test(env.DP_APPANG_CALLBACK_SECRET || '')) {
    return appangReply(status ? 200 : 503,'WAITING_FOR_CONFIGURATION',{available:false});
  }
  const params = [scope.roomId,scope.clinic,scope.hospitalId];
  const eligible = 'SELECT p.room_id,p.clinic,p.hospital_id FROM dp_tnk_pilot_room p JOIN dp_guardian_guest_rooms g '+
    'ON g.id=p.room_id AND g.clinic=p.clinic AND g.hospital_id=p.hospital_id '+
    'WHERE p.slot=1 AND g.id=? AND g.clinic=? AND g.hospital_id=?';
  try {
    if (!await db.prepare(eligible).bind(...params).first()) return appangReply(status ? 200 : 403,'PILOT_ROOM_REQUIRED',{available:false});
    if (status) {
      const last = await db.prepare('SELECT points,received_at_ms FROM dp_appang_pilot_points WHERE room_id=? ORDER BY id DESC LIMIT 1')
        .bind(scope.roomId).first();
      return appangReply(200,'TEST_READY',{available:true,lastTestReceipt:last ? {points:last.points,receivedAtMs:last.received_at_ms} : null});
    }
    if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return appangReply(415,'JSON_REQUIRED');
    const body = await smallJson(request);
    if (body?.consent !== true || body.provider !== 'appang' || Object.keys(body).length !== 2) return appangReply(400,'APPANG_CONSENT_REQUIRED');
    if (!appangInvited(request,env)) return appangReply(403,'PILOT_INVITATION_UNAVAILABLE');
    await db.prepare('INSERT INTO dp_appang_pilot_room(slot,room_id,clinic,hospital_id,token,consent_at_ms) '+
      'SELECT 1,ok.room_id,ok.clinic,ok.hospital_id,?,? FROM ('+eligible+') ok WHERE 1 ON CONFLICT(slot) DO NOTHING')
      .bind(createAppangParticipantId(), Date.now(), ...params).run();
    const member = await db.prepare('SELECT token FROM dp_appang_pilot_room WHERE slot=1 AND room_id=? AND clinic=? AND hospital_id=?')
      .bind(...params).first();
    if (!member) return appangReply(403,'PILOT_ROOM_REQUIRED');
    return appangReply(200,'TEST_LAUNCH',{url:buildAppangTestUrl({appKey:env.DP_APPANG_APP_KEY,participantId:member.token})});
  } catch { return appangReply(503,'STORAGE_UNAVAILABLE'); }
}

const ELIGIBLE_ROLES = new Set(['hospital','vet','enterprise']);
const NO_STORE = Object.freeze({'Cache-Control':'private, no-store','Content-Type':'application/json'});
const respond = (status, body) => ({status, headers:NO_STORE, body:Object.freeze(body)});

// DEV-only. authenticate and authorizeOwnRoom must be trusted SERVER adapters.
// Use the actual member's active/verified room membership and owner scope;
// neither a browser snapshot nor a role in a query/body is authorization.
export function createOwnRoomRewardStatus({mode, authenticate, authorizeOwnRoom, isAllowedDevActor, readOwnBalance}={}) {
  if (mode!=='dev-read-only' || [authenticate,authorizeOwnRoom,isAllowedDevActor,readOwnBalance].some(fn=>typeof fn!=='function')) {
    throw new Error('DEV_REWARD_STATUS_CONFIG_REQUIRED');
  }
  return async function getStatus({method, request, roomId}={}) {
    if (method!=='GET') return respond(405,{state:'method-not-allowed'});
    if (typeof roomId!=='string'||!roomId.length||roomId.length>128) return respond(400,{state:'invalid-room'});
    try {
      const actor = await authenticate(request);
      if (typeof actor?.personId!=='string'||!actor.personId||actor.active!==true) return respond(401,{state:'sign-in-required'});
      if (await isAllowedDevActor({personId:actor.personId})!==true) return respond(403,{state:'room-not-authorized'});
      const scope = await authorizeOwnRoom({personId:actor.personId,roomId});
      if (scope?.personId!==actor.personId||scope?.roomId!==roomId||scope.active!==true||
          scope.verified!==true||!ELIGIBLE_ROLES.has(scope.kind)||
          (scope.kind==='hospital'&&scope.isOwner!==true)) return respond(403,{state:'room-not-authorized'});
      // Balances are personal, not shared across enterprise/clinic staff.
      const balance = await readOwnBalance({personId:actor.personId});
      if (balance===null) return respond(200,{state:'not-connected',kind:scope.kind,participationEnabled:false});
      if (!Number.isSafeInteger(balance)||balance<0) return respond(503,{state:'unavailable'});
      return respond(200,{state:'available',kind:scope.kind,points:balance,participationEnabled:false});
    } catch {
      return respond(503,{state:'unavailable'});
    }
  };
}

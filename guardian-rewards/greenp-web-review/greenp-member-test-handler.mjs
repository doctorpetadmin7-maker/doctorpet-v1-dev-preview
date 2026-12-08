import {createGreenpTestHandler} from './greenp-test-handler.mjs';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Existing Work boundary adapters only: the same authenticated Supabase bearer
// must back both the account and offerwall_my_room_dev calls. Not an HTTP mount.
export function createGreenpMemberTestHandler(env, {
  readVerifiedWorkMember,readGreenpConsent,authorizeQa,...launch
} = {}){
  const consentVersion=env?.DP_GREENP_TEST_CONSENT_VERSION;
  if(typeof consentVersion!=='string'||!/^greenp-dev-[a-z0-9-]{1,48}$/.test(consentVersion)||
    [readVerifiedWorkMember,readGreenpConsent,authorizeQa].some(fn=>typeof fn!=='function')){
    return createGreenpTestHandler(null);
  }
  return createGreenpTestHandler(env,{
    ...launch,
    async authenticate(request){
      // readVerifiedWorkMember verifies identity with /auth/v1/user and resolves
      // same account's offerwall_my_room_dev; it must not take IDs from request.
      const record=await readVerifiedWorkMember(request);
      if(record?.source!=='work-member-dev'||record.registered!==true||record.active!==true||
        typeof record.authUserId!=='string'||!uuid.test(record.authUserId)||
        record.memberId!==record.authUserId) return null;
      return {active:true,id:record.authUserId};
    },
    async authorizeQa(actor){
      if(await authorizeQa(actor)!==true)return false;
      // No hospital requirement. Standalone and linked members use account ID;
      // only the dedicated provider alias is passed to the vendor launch URL.
      const consent=await readGreenpConsent({memberId:actor.id,provider:'greenp',version:consentVersion});
      return consent?.memberId===actor.id&&consent.provider==='greenp'&&
        consent.version===consentVersion&&consent.accepted===true&&consent.revoked===false;
    }
  });
}

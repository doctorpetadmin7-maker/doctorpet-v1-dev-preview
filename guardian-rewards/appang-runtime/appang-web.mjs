// Server-side preparation for the NAS mobile WEB test offerwall.

export function createAppangParticipantId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return 'ap_' + Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

export function buildAppangTestUrl({appKey, participantId} = {}) {
  if (typeof appKey !== 'string' || [...appKey].length !== 32 || /[\p{C}\s]/u.test(appKey)) {
    throw new Error('APPANG_PLACEMENT_KEY_REQUIRED');
  }
  if (typeof participantId !== 'string' || !/^ap_[0-9a-f]{32}$/.test(participantId)) {
    throw new Error('APPANG_PARTICIPANT_ID_REQUIRED');
  }
  const url = new URL('https://ow.appang.kr/oww');
  url.searchParams.set('ak', appKey);
  url.searchParams.set('uid', participantId);
  url.searchParams.set('ud', participantId);
  url.searchParams.set('tm', '1');
  return url.href;
}

// Unmounted DEV integration for the existing independent-offerwall member store.
import { createAppangDevLaunchHandler } from './appang-dev-launch.mjs';

export const appangIndependentTestPath = '/api/rewards/appang/dev-launch';
const noStore = { 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' };
const reject = (status) => new Response(null, { status, headers: noStore });

export function createAppangIndependentMemberDevRoute({
  mode, appKey, trustedOrigin, approvedSubjectId, resolveAuthenticatedSession,
  readIndependentMember, readAppangTestEnrollment,
} = {}) {
  const bindingsReady = typeof readIndependentMember === 'function' &&
    typeof readAppangTestEnrollment === 'function';

  const launch = createAppangDevLaunchHandler({
    mode: bindingsReady ? mode : undefined,
    appKey,
    trustedOrigin,
    approvedSubjectId,
    resolveAuthenticatedSession,
    async readTestEnrollment(subjectId) {
      // Both readers query existing server-side stores. Ordinary membership
      // has its own approval; do not manufacture a clinic/room relationship.
      const member = await readIndependentMember(subjectId);
      if (!member || member.authSubjectId !== subjectId || member.active !== true ||
          typeof member.memberId !== 'string' || !member.memberId.trim()) return null;
      const grant = await readAppangTestEnrollment(member.memberId);
      if (!grant || grant.memberId !== member.memberId || grant.provider !== 'appang' ||
          grant.testOnly !== true || grant.active !== true || grant.consented !== true) return null;
      return {
        subjectId,
        active: true,
        consented: true,
        participantId: grant.participantId,
      };
    },
  });

  return async function route(request) {
    const url = new URL(request.url);
    if (url.pathname !== appangIndependentTestPath) return null;
    if (url.origin !== trustedOrigin || url.search) return reject(404);
    if (request.body !== null) return reject(400);
    // Existing handler enforces DEV mode, issued key format, approved subject,
    // POST and matching Origin. Only its NAS-specific alias leaves this host.
    const result = await launch(request);
    if (result.status !== 303) return result;
    const href = result.headers.get('Location');
    if (!href) return reject(503);
    // Authenticated fetch clients must not navigate via a cross-origin fetch
    // redirect. Return the result for an explicit user click in a new tab.
    return new Response(JSON.stringify({ href, target: '_blank', rel: 'noopener noreferrer' }), {
      status: 200, headers: { ...noStore, 'Content-Type': 'application/json; charset=utf-8' },
    });
  };
}

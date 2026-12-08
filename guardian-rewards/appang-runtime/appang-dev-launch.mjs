// Unmounted DEV-only launch adapter. Never log the redirect or its query.
import { buildAppangTestUrl } from './appang-web.mjs';

const headers = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
};
const reject = (status) => new Response(null, { status, headers });

export function createAppangDevLaunchHandler({
  mode, appKey, trustedOrigin, approvedSubjectId,
  resolveAuthenticatedSession, readTestEnrollment,
} = {}) {
  let configured = false;
  try {
    configured = mode === 'dev-test' &&
      new URL(trustedOrigin).origin === trustedOrigin &&
      trustedOrigin.startsWith('https://') &&
      typeof approvedSubjectId === 'string' && approvedSubjectId.trim().length > 0 &&
      typeof resolveAuthenticatedSession === 'function' &&
      typeof readTestEnrollment === 'function';
    if (configured) buildAppangTestUrl({ appKey, participantId: 'ap_' + '0'.repeat(32) });
  } catch {
    configured = false;
  }

  // The host supplies its verified, server-side session reader and DEV enrollment
  // lookup. Never derive identity/consent from request query, form, or custom headers.
  return async function launch(request) {
    if (!configured) return reject(404);
    if (request.method !== 'POST') return reject(405);
    if (request.headers.get('Origin') !== trustedOrigin) return reject(403);

    try {
      const session = await resolveAuthenticatedSession(request);
      if (!session?.subjectId) return reject(401);
      if (session.subjectId !== approvedSubjectId) return reject(403);

      const enrollment = await readTestEnrollment(session.subjectId);
      if (enrollment?.subjectId !== session.subjectId ||
          enrollment.active !== true || enrollment.consented !== true) return reject(403);

      const location = buildAppangTestUrl({ appKey, participantId: enrollment.participantId });
      return new Response(null, { status: 303, headers: { ...headers, Location: location } });
    } catch {
      return reject(503);
    }
  };
}

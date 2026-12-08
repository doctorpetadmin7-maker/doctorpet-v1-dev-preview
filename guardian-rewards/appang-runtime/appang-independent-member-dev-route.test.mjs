import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appangIndependentTestPath, createAppangIndependentMemberDevRoute } from './appang-independent-member-dev-route.mjs';

const origin = 'https://dev.example.invalid';
const subjectId = 'synthetic-auth-subject';
const memberId = 'synthetic-independent-member';
const appKey = 'synthetic'.padEnd(32, 'x');
const participantId = 'ap_' + 'd2'.repeat(16);
const member = { authSubjectId: subjectId, memberId, active: true };
const grant = { memberId, provider: 'appang', testOnly: true, active: true, consented: true, participantId };
const config = {
  mode: 'dev-test', appKey, trustedOrigin: origin, approvedSubjectId: subjectId,
  resolveAuthenticatedSession: async request =>
    request.headers.get('Authorization') === 'Bearer local-fixture-only' ? { subjectId } : null,
  readIndependentMember: async authSubject => authSubject === subjectId ? member : null,
  readAppangTestEnrollment: async id => id === memberId ? grant : null,
};
const request = ({ path = appangIndependentTestPath, from = origin,
  urlOrigin = origin, token = 'local-fixture-only', method = 'POST', body } = {}) =>
  new Request(urlOrigin + path, {
    method, body,
    headers: { Origin: from, Authorization: 'Bearer ' + token },
  });

test('authorizes existing independent member with no clinic; NAS sees opaque alias only', async () => {
  const route = createAppangIndependentMemberDevRoute(config);
  const response = await route(request());
  assert.equal(response.status, 200);
  const link = await response.json();
  const url = new URL(link.href);
  assert.deepEqual([link.target, link.rel], ['_blank', 'noopener noreferrer']);
  assert.equal(response.headers.get('Location'), null);
  assert.equal(url.origin + url.pathname, 'https://ow.appang.kr/oww');
  assert.deepEqual([...url.searchParams], [['ak', appKey], ['uid', participantId], ['ud', participantId], ['tm', '1']]);
  assert.ok(!url.href.includes(subjectId) && !url.href.includes(memberId));
  assert.equal(response.headers.get('Referrer-Policy'), 'no-referrer');
  const second = await route(request());
  assert.equal((await second.json()).href, url.href);
});

test('is closed by default or without both existing identity bindings and WEB key', async () => {
  for (const opts of [{}, { ...config, mode: 'production' }, { ...config, appKey: '' },
    { ...config, readIndependentMember: undefined }, { ...config, readAppangTestEnrollment: undefined }]) {
    const res = await createAppangIndependentMemberDevRoute(opts)(request());
    assert.equal(res.status, 404);
    assert.equal(res.headers.get('Location'), null);
  }
});

test('rejects wrong existing member mapping and invalid cross-provider or live grants', async () => {
  for (const row of [null, { ...member, authSubjectId: 'incorrect' },
    { ...member, memberId: 'unknown' }, { ...member, active: false }]) {
    const res = await createAppangIndependentMemberDevRoute({
      ...config, readIndependentMember: async () => row,
    })(request());
    assert.equal(res.status, 403);
    assert.equal(res.headers.get('Location'), null);
  }
  for (const row of [null, { ...grant, memberId: 'incorrect' },
    { ...grant, provider: 'tnk' }, { ...grant, active: false },
    { ...grant, testOnly: false }, { ...grant, consented: false }]) {
    const res = await createAppangIndependentMemberDevRoute({
      ...config, readAppangTestEnrollment: async () => row,
    })(request());
    assert.equal(res.status, 403);
    assert.equal(res.headers.get('Location'), null);
  }
});

test('rejects identity in query/body and denies requests that do not carry the original session', async () => {
  const route = createAppangIndependentMemberDevRoute(config);
  assert.equal(await route(request({ path: '/unknown' })), null);
  const cases = [
    [{ method: 'GET' }, 405],
    [{ token: 'wrong' }, 401],
    [{ from: 'https://other.example.invalid' }, 403],
    [{ urlOrigin: 'https://other.example.invalid' }, 404],
    [{ path: appangIndependentTestPath + '?uid=untrusted' }, 404],
    [{ body: 'uid=untrusted' }, 400],
  ];
  for (const [opts, status] of cases) {
    const result = await route(request(opts));
    assert.equal(result.status, status);
    assert.equal(result.headers.get('Location'), null);
  }
});

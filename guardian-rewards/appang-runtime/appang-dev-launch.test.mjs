import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAppangDevLaunchHandler } from './appang-dev-launch.mjs';

const origin = 'https://dev.example.invalid';
const subject = 'synthetic-owner';
const participantId = 'ap_' + 'ab'.repeat(16);
const key = 'synthetic'.padEnd(32, 'x');
const enrolled = { subjectId: subject, active: true, consented: true, participantId };
const config = {
  mode: 'dev-test', appKey: key, trustedOrigin: origin, approvedSubjectId: subject,
  resolveAuthenticatedSession: async () => ({ subjectId: subject }),
  readTestEnrollment: async () => enrolled,
};
const request = (method = 'POST', from = origin) =>
  new Request(origin + '/dev/appang/launch?uid=untrusted', {
    method, headers: from == null ? {} : { Origin: from },
  });
const checkRejected = async (cfg, status, req = request()) => {
  const response = await createAppangDevLaunchHandler(cfg)(req);
  assert.equal(response.status, status);
  assert.equal(response.headers.get('Location'), null);
  assert.equal(await response.text(), '');
};

test('is closed by default, in production, and with absent or malformed bindings', async () => {
  for (const cfg of [undefined, { ...config, mode: 'production' },
    { ...config, appKey: '' }, { ...config, approvedSubjectId: ' ' },
    { ...config, trustedOrigin: origin + '/path' },
    { ...config, trustedOrigin: 'http://dev.example.invalid' }]) {
    await checkRejected(cfg, 404);
  }
});

test('accepts only same-origin POST; no identity lookup for invalid requests', async () => {
  const cfg = { ...config, resolveAuthenticatedSession: async () => assert.fail('unexpected read') };
  await checkRejected(cfg, 405, request('GET'));
  await checkRejected(cfg, 403, request('POST', 'https://other.example.invalid'));
  await checkRejected(cfg, 403, request('POST', null));
});

test('rejects missing or non-allowlisted session before enrollment lookup', async () => {
  const cfg = { ...config, readTestEnrollment: async () => assert.fail('unexpected read') };
  await checkRejected({ ...cfg, resolveAuthenticatedSession: async () => null }, 401);
  await checkRejected({
    ...cfg, resolveAuthenticatedSession: async () => ({ subjectId: 'another-member' }),
  }, 403);
});

test('rejects missing, mismatched, inactive, or non-consenting enrollment', async () => {
  for (const value of [
    null, { ...enrolled, subjectId: 'another-member' }, { ...enrolled, active: false },
    { ...enrolled, consented: false },
  ]) {
    await checkRejected({ ...config, readTestEnrollment: async () => value }, 403);
  }
});

test('redirects only the approved participant to official WEB TEST with no storage or referral', async () => {
  const response = await createAppangDevLaunchHandler(config)(request());
  assert.equal(response.status, 303);
  const url = new URL(response.headers.get('Location'));
  assert.equal(url.origin + url.pathname, 'https://ow.appang.kr/oww');
  assert.deepEqual([...url.searchParams], [['ak', key], ['uid', participantId],
    ['ud', participantId], ['tm', '1']]);
  assert.equal(response.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(response.headers.get('Referrer-Policy'), 'no-referrer');
  assert.equal(await response.text(), '');
});

test('lookup errors or malformed aliases produce no URL, key, or error body', async () => {
  await checkRejected({
    ...config, readTestEnrollment: async () => { throw new Error('internal failure'); },
  }, 503);
  await checkRejected({
    ...config, readTestEnrollment: async () => ({ ...enrolled, participantId: 'personal-id' }),
  }, 503);
});

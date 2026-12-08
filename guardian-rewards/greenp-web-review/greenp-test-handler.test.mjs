import test from 'node:test';
import assert from 'node:assert/strict';
import { createGreenpTestHandler } from './greenp-test-handler.mjs';

const env = {DP_GREENP_TEST_MODE: 'isolated-greenp-dev', DP_GREENP_TEST_APPCODE: 'fixture_app'};
const request = (suffix = '', method = 'GET') =>
  new Request('https://qa.example.invalid/internal/qa/greenp/launch' + suffix, {method});
const placement = {environment:'isolated-qa', deploymentApproved:true, isolatedCallbackReady:true, id:'placement'};
const adapters = {
  authenticate: async () => ({active:true, id:'tester'}),
  authorizeQa: async () => true,
  readContractApproval: async () => ({approved:true, placementId:'placement'}),
  readOfficialQaApproval: async () => ({providerConfirmed:true, appFreeMobileWeb:true,
    placementId:'placement', expiresAt:200}),
  resolvePlacement: async () => placement,
  getOrCreateProviderAlias: async () => 'gp_' + '0'.repeat(32),
  now: () => 100,
};

test('only a fully approved request redirects and uses the server binding', async () => {
  const result = await createGreenpTestHandler(env, adapters)(request());
  assert.equal(result.status, 303);
  const target = new URL(result.headers.get('Location'));
  assert.equal(target.origin, 'https://api.greenp.kr');
  assert.equal(target.pathname, '/quiz_offerwall.html');
  assert.equal(target.searchParams.get('appcode'), env.DP_GREENP_TEST_APPCODE);
  assert.deepEqual([...target.searchParams.keys()], ['appcode','app_uid']);
  assert.equal(result.headers.get('Referrer-Policy'), 'no-referrer');
  assert.match(result.headers.get('Cache-Control'), /no-store/);
  assert.equal(await result.text(), '');
});

test('configuration, mount path and method are enforced', async () => {
  for (const [config, req, code] of [
    [{}, request(), 404], [{...env, DP_GREENP_TEST_APPCODE:''}, request(), 404],
    [env,request('?appcode=override'),404], [env, request('/other'),404],
    [env,request('', 'POST'),405],
  ]) {
    const result = await createGreenpTestHandler(config, adapters)(req);
    assert.equal(result.status, code);
    assert.equal(result.headers.has('Location'), false);
  }
});

test('unready callback, absent partner approval, or denied accounts never redirect', async () => {
  for (const override of [
    {resolvePlacement: async () => ({...placement, isolatedCallbackReady:false})},
    {readOfficialQaApproval: async () => null},
    {authenticate: async () => null},
    {authorizeQa: async () => false},
  ]) {
    const result = await createGreenpTestHandler(env,{...adapters,...override})(request());
    assert.equal(result.status, 404);
    assert.equal(result.headers.has('Location'), false);
  }
});

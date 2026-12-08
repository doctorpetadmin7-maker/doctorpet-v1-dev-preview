import { createGreenpDevLaunch } from './greenp-dev-launch.mjs';

const path = '/internal/qa/greenp/launch';
const responseHeaders = {
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
  'X-Robots-Tag': 'noindex, nofollow',
};

// Mount only on the isolated TEST server. Supply the existing trusted
// authentication, approval, placement metadata and pseudonym adapters.
export function createGreenpTestHandler(env, adapters) {
  const disabled = () => new Response(null, {status: 404, headers: responseHeaders});
  if (env?.DP_GREENP_TEST_MODE !== 'isolated-greenp-dev' ||
      !env.DP_GREENP_TEST_APPCODE || typeof adapters?.resolvePlacement !== 'function') {
    return disabled;
  }

  const launch = createGreenpDevLaunch({
    ...adapters,
    mode: 'isolated-greenp-dev',
    resolvePlacement: async () => {
      const placement = await adapters.resolvePlacement();
      if (!placement) return null;
      return {...placement, appcode: env.DP_GREENP_TEST_APPCODE};
    },
  });

  return async request => {
    const url = new URL(request.url);
    if (url.pathname !== path || url.search || url.protocol !== 'https:') return disabled();
    if (request.method !== 'GET') {
      return new Response(null, {status: 405, headers: {...responseHeaders, Allow: 'GET'}});
    }
    const result = await launch(request);
    if (result.state !== 'QA_LINK_READY') return disabled();
    return new Response(null, {status: 303, headers: {...responseHeaders, Location: result.url}});
  };
}

import assert from 'node:assert/strict';
import { PROVIDERS, LIVE_REWARDS_ENABLED, providerStatus, renderGuardianRewardPreview } from '../shared/guardian-rewards.mjs';
assert.equal(PROVIDERS.length,8);
assert.equal(new Set(PROVIDERS.map(p=>p.id)).size,8);
assert.equal(LIVE_REWARDS_ENABLED,false);
const html=renderGuardianRewardPreview();
for (const p of PROVIDERS) {
  assert.equal(providerStatus(p.id),'UNCONNECTED');
  assert.ok(html.includes(p.name));
}
assert.equal(providerStatus('unknown'),'UNKNOWN');
assert.ok(html.includes('현재 포인트를 적립하거나 사용할 수 없습니다.'));
assert.ok(!/<(?:input|iframe|form)\b/.test(html));
assert.ok(!/https?:\/\//.test(html));
assert.ok(html.includes('data-page="guardianBenefits"'));
assert.ok(html.includes('data-page="home"'));
console.log('Guardian reward preview checks passed');

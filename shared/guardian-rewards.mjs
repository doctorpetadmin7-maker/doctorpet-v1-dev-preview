// DEV UI only. This file never calls an ad network or grants points.
export const PROVIDERS = Object.freeze([
  Object.freeze({id:'buzzvil',name:'버즈빌'}),
  Object.freeze({id:'tnk',name:'TNK팩토리'}),
  Object.freeze({id:'adison',name:'엔비티 애디슨'}),
  Object.freeze({id:'adpopcorn',name:'애드팝콘'}),
  Object.freeze({id:'pincrux',name:'핀크럭스'}),
  Object.freeze({id:'apppang',name:'앱팡'}),
  Object.freeze({id:'greenp',name:'그린피(애드포러스)'}),
  Object.freeze({id:'jeonggam',name:'정감 오퍼월'})
]);
export const LIVE_REWARDS_ENABLED = false;
// Never allow a browser flag, provider name, or URL parameter to authorize a payout.
export function providerStatus(id) {
  if (!PROVIDERS.some(p => p.id === id)) return 'UNKNOWN';
  return 'UNCONNECTED';
}
export function renderGuardianRewardPreview() {
  return `<section class="panel">
    <span class="slot-badge">개발 시안 · 실제 지급 미연동</span>
    <h2>내 포인트</h2><p>잔액 조회 연결 전</p>
    <div class="guardian-categories"><div>적립 내역<small>연동 준비 중</small></div><div>사용 내역<small>연동 준비 중</small></div></div>
    <p class="guardian-note">광고 수익과 포인트는 제휴사 검증 및 정산 정책 확정 후 적용됩니다. 현재 포인트를 적립하거나 사용할 수 없습니다.</p>
  </section><section class="panel section"><h2>포인트 적립하기</h2>
    <p>연동 예정 광고 파트너 8곳입니다. 실제 제휴 완료 또는 광고 제공을 의미하지 않습니다.</p>
    <div class="guardian-categories">${PROVIDERS.map(p=>`<div data-reward-provider="${p.id}">${p.name}<small>제휴·연동 준비 중</small></div>`).join('')}</div>
    <p><a class="secondary" href="./guardian-rewards/tnk-preview.html">TNK 모의 적립 체험</a></p>
    <p>광고 시청·미션은 제휴사별 제공 방식과 이용 조건을 확인한 뒤 연결합니다.</p>
  </section><section class="panel section"><h2>리워드 오픈몰</h2>
    <div class="guardian-categories"><div>사료·간식<small>상품 준비 중</small></div><div>반려동물 용품<small>상품 준비 중</small></div><div>쿠폰·혜택<small>상품 준비 중</small></div></div>
    <p>상품 등록과 포인트 결제는 아직 연결되지 않았습니다.</p>
    <button class="secondary" data-page="guardianBenefits">현재 이용 가능한 캠페인·혜택 확인</button>
    <button class="secondary" data-page="home">보호자 홈</button>
  </section>`;
}

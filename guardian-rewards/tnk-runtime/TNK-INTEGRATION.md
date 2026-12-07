# TNK WEB 오퍼월 운영 연결

기준일: 2026-12-07, 한국. 이 변경은 기존 보호자 건강관리실 Worker와 D1에 TNK 경로를 추가한다. 실제 TNK 매체 키가 없을 때는 광고를 요청하거나 포인트를 만들지 않는다.

## 현재 개통 상태

운영 연결 코드를 기존 보호자 건강관리실 Worker에 배포했다. 실제 닥터펫 TNK 매체 App ID·App Key는 아직 서버에 설정되지 않아 광고 진입이 비활성 상태다. 실제 광고 노출·참여 완료·TNK 실콜백·유상 매출을 확인한 결과가 아니다.

공식 소개서는 TNK 로그인 → 퍼블리셔 → Incentive → 매체관리 → 앱 추가 → 상세에서 App ID/App Key 확인 절차를 설명한다. 발급·매체 승인·포인트 전환율·실제 테스트 확인 후 설정한다.

## 운영 연결 경로

| 기능 | 경로 / 동작 |
| --- | --- |
| 비밀값 없는 준비 상태 | `GET /api/rewards/tnk/status` |
| 보호자 잔액 | `GET /api/direct-care/chat/rewards/status?clinic=…&room=…&side=guardian` |
| 광고 참여 진입 | `POST /api/direct-care/chat/rewards/launch?clinic=…&room=…&side=guardian`, JSON `{"consent":true}` |
| TNK 통지 수신 | `POST /api/rewards/tnk/callback/<별도 무작위 비밀값>` |

기존 `buildCareRouter`와 `createGuestRoomService`에서 보호자 Bearer, 병원 공개 상태, 병원 ID, 방 ID, 토큰 해시를 확인한다. 브라우저가 보낸 병원·회원 식별값을 권한으로 신뢰하지 않는다. 정상 보호자에게만 포인트 메뉴를 설치하고 세션 실패 시 광고 URL과 동의를 지운다. 무료 건강관리실 이용은 광고 참여와 관계없다.

운영 origin은 `https://doctorpet-clinic-pair-trial.suppoess77.chatgpt.site`다. drpet.kr는 기존 건강관리실 연결을 계속 사용한다. drpet.kr 정적 화면을 Worker로 전환하거나 기존 데이터·인증을 옮기지 않는다.

## 서버 설정

| 이름 | 값 / 의미 |
| --- | --- |
| `DP_TNK_APP_ID` | 승인된 닥터펫 WEB 매체 ID. 광고 캠페인 ID와 다름 |
| `DP_TNK_APP_KEY` | TNK 매체 App Key, 서버 secret |
| `DP_TNK_CALLBACK_SECRET` | 암호학적 무작위 32바이트의 소문자 64자리 hex, 서버 secret |
| `DP_TNK_POLICY_VERSION` | `tnk-web-20261207-v1` |
| `DP_TNK_APPROVED` | 실제 매체 및 포인트 설정 확인 후 `on` |
| `DP_TNK_MODE` | 실제 개통 검증 시 `live`, 미설정/다른 값이면 신규 진입 중지 |
| `DB` | 기존 D1 binding |

App Key와 콜백 비밀값은 Sites 환경 비밀값으로만 설정한다. 콜백의 전체 URL은 TNK 대시보드의 포인트 자체 관리 URL에만 등록한다. 공개 상태 응답, 프론트 번들, GitHub, 문서 또는 애플리케이션 로그에 포함하지 않는다. 인프라 접근 로그에 URL이 남는 경우 로그 접근도 제한해야 한다.

`md_chk = MD5(app_key + md_user_nm + seq_id)`는 금액을 포함하지 않는다. 그래서 HTTPS의 비밀 콜백 경로와 TNK 체크섬을 모두 검사한다. 비밀 경로는 닥터펫 측 보완 설계이며 TNK 공식 요구사항으로 표현하지 않는다. 문서가 POST Content-Type을 확정하지 않아 구현은 `application/x-www-form-urlencoded`를 받으며, 실제 TNK 테스트 요청으로 확인한다. WEB 정산금액은 현재 공식 WEB 문서에 맞춰 정수로 처리한다. S2S의 소수 금액 명세를 WEB에 임의 적용하지 않는다.

신규 광고를 중지할 때에는 `DP_TNK_MODE`만 중지하고, 이미 시작한 광고의 지연 보상을 받도록 기존 App ID·App Key·콜백 비밀값은 유지한다. 콜백 수신은 신규 광고 진입 스위치와 별도로 동작한다. 비밀값 유출 시에는 별도 사고 대응으로 키를 교체하고 TNK와 미수신 건을 대조해야 한다.

## 저장 및 적립 의미

`0031_tnk_rewards.sql`은 기존 테이블을 바꾸지 않고 다음 네 테이블과 한 인덱스를 추가한다.

- `dp_tnk_participants`: 매체·보호자 방별 불투명 난수 토큰, 원본 병원 귀속, 동의 시각·정책 버전.
- `dp_tnk_receipts`: `(provider, placement, seq_id)` 유일키, 정확한 정수 문자열 금액·포인트, 광고·시각, 본문 지문.
- `dp_tnk_point_ledger`: 거래당 한 건의 보호자 포인트 기록. TNK의 `pay_pnt` 전액을 반영한다.
- `dp_tnk_hospital_attribution_pending`: 원본 병원과 정산 기준 금액 보존. 병원 현금 지급 상태는 `PENDING_AGREEMENT`.

거래·포인트·병원 귀속을 하나의 D1 `batch()`에 넣어 함께 확정한다. 정상 저장 후에만 HTTP 200을 반환한다. 동일 재전송은 추가 적립 없이 200, 같은 거래 ID의 다른 본문은 409, 저장 실패는 비200이다. DB가 실패하면 잔액을 0으로 꾸며 반환하지 않는다. 광고 연결을 중지한 뒤에도 기존 적립 잔액은 그대로 읽는다.

현재 적립 계정은 기존 **보호자 방 ID**를 기준으로 한다. 다른 병원 방, 새 기기에서 별도 신규 등록한 방을 동일인으로 임의 통합하지 않는다. 기존 기기 연결로 같은 방을 복구하면 같은 기록을 읽는다. 전화번호·건강정보로 지갑을 합치지 않는다. 실제 현금 출금·포인트 사용·교환·환불/취소 API는 이번 변경에 포함하지 않는다.

대표님이 정한 순매체 수익 기준 보호자 50%, 원본 병원 5–10%, 직접 소개 병원 5–10%, 나머지 닥터펫 구조는 기존 정책안으로 유지한다. TNK가 안내하는 `pay_pnt`를 다시 절반으로 차감하지 않는다. 광고를 열기 전에 TNK 환산율과 실제 포인트 단위를 맞춘다. 병원 및 직접 소개 병원의 지급 허용과 확정 추천 관계는 실제 협의/원본 자료 확인 전 자동 지급하지 않는다. 이번 원장은 확인된 원본 병원의 귀속과 정산 기준을 보존하므로 향후 대조가 가능하다.

## 실제 개통 검증

1. 기존 TNK 계정에서 닥터펫 매체 존재 여부와 WEB용 매체 상태를 확인한다. 신규 가입과 약관 동의가 필요한 경우 대표님이 직접 처리한다.
2. 발급된 키는 서버 secret에 설정하고, 포인트 환산율·게시 상태·자체 서버 Callback URL을 TNK 관리자에서 확인한다.
3. 기존 승인된 보호자 방에서 광고 목록을 열어 실제 TNK 광고가 표시되는지 확인한다. 예시 키·다른 매체 키·임의 ADID는 사용하지 않는다.
4. TNK가 허용한 테스트 광고를 완료하고, 실제 수신 거래와 보호자 포인트 한 건을 대조한다. 같은 통지의 재시도가 추가 적립을 만들지 않는지 확인한다.
5. 테스트 실적과 유상 정산 실적을 구분한다. 앱/PC/모바일 브라우저별 지원 및 취소 처리는 TNK 확인 범위를 기록한다.

## 검증 범위

`node --test tests/tnk-rewards.test.mjs tests/guardian-rewards-ui.test.mjs tests/tnk-router-integration.test.mjs`가 핵심 검사다. 실제 Node SQLite로 트랜잭션과 롤백, 동시 재전송, 타 보호자 차단, 잘못된 출처·동의·금액·크기, 미설정 상태를 실행한다. Cloudflare가 제공하는 MD5 WebCrypto만 Node에서 테스트용으로 대응한다. 이 검사는 실제 TNK 광고 송출이나 운영 사용자 참여의 증거가 아니다.

## 공식 근거

- WEB: https://github.com/tnkfactory/web_offerwall_api/blob/main/docs/index.md
- 소개서: https://cdn1.tnkfactory.com/tnk_product_introduction_iad.pdf
- Cloudflare D1 batch: https://developers.cloudflare.com/d1/worker-api/d1-database/
- Cloudflare MD5 WebCrypto: https://developers.cloudflare.com/workers/runtime-apis/web-crypto/

# TNK WEB 오퍼월 운영 연결

닥터펫 보호자 건강관리실에서 선택한 광고의 포인트를 기존 보호자 방에 적립한다. 운영 코드와 `drizzle` 마이그레이션은 같은 버전으로 배포한다. 운영 배포, TNK 관리자 테스트, 광고 노출, 실제 적립은 각각 확인 시점과 결과를 기록한다.

## 운영 연결 경로

| 기능 | 경로 / 동작 |
| --- | --- |
| 비밀값 없는 준비 상태 | `GET /api/rewards/tnk/status` |
| 보호자 잔액 | `GET /api/direct-care/chat/rewards/status?clinic=…&room=…&side=guardian` |
| 광고 참여 진입 | `POST /api/direct-care/chat/rewards/launch?clinic=…&room=…&side=guardian`, JSON `{"consent":true}` |
| TNK 통지 수신 | `POST /api/rewards/tnk/callback/<별도 무작위 비밀값>` |
| TNK 관리자 진단 통지 | `POST /api/rewards/tnk/callback-test/<같은 비밀값>` |

기존 `buildCareRouter`와 `createGuestRoomService`에서 보호자 Bearer, 병원 공개 상태, 병원 ID, 방 ID, 토큰 해시를 확인한다. 브라우저가 보낸 병원·회원 식별값을 권한으로 신뢰하지 않는다. 정상 보호자에게만 포인트 메뉴를 설치하고 세션 실패 시 광고 URL과 동의를 지운다. 무료 건강관리실 이용은 광고 참여와 관계없다.

운영 origin은 `https://doctorpet-clinic-pair-trial.suppoess77.chatgpt.site`다. drpet.kr는 기존 건강관리실 연결을 계속 사용한다. drpet.kr 정적 화면을 Worker로 전환하거나 기존 데이터·인증을 옮기지 않는다.

## 서버 설정

| 이름 | 값 / 의미 |
| --- | --- |
| `DP_TNK_APP_ID` | TNK 대시보드에 표시된 WEB 매체 App ID 원문. 하이픈이 있는 36자 UUID도 그대로 설정 |
| `DP_TNK_APP_KEY` | TNK 매체 App Key, 서버 secret |
| `DP_TNK_CALLBACK_SECRET` | 암호학적 무작위 32바이트의 소문자 64자리 hex, 서버 secret |
| `DP_TNK_POLICY_VERSION` | `tnk-web-20261207-v1` |
| `DP_TNK_APPROVED` | 실제 매체 및 포인트 설정 확인 후 `on` |
| `DP_TNK_MODE` | 실제 개통 검증 시 `live`, 미설정/다른 값이면 신규 진입 중지 |
| `DB` | 기존 D1 binding |

App Key와 콜백 비밀값은 Sites 환경 비밀값으로만 설정한다. 콜백의 전체 URL은 TNK 대시보드의 포인트 자체 관리 URL에만 등록한다. 공개 상태 응답, 프론트 번들, GitHub, 문서 또는 애플리케이션 로그에 포함하지 않는다. 인프라 접근 로그에 URL이 남는 경우 로그 접근도 제한해야 한다.

`md_chk = MD5(app_key + md_user_nm + seq_id)`는 금액을 포함하지 않는다. 그래서 HTTPS의 비밀 콜백 경로와 TNK 체크섬을 모두 검사한다. 비밀 경로는 닥터펫 측 보완 설계이며 TNK 공식 요구사항으로 표현하지 않는다. 수신 서버는 `application/x-www-form-urlencoded` 형식의 POST를 받는다. 실제 지급 경로는 WEB 가이드의 정수 원화·포인트 기준으로 검증한다. 관리자 진단 요청에서 관측된 필드 형식은 아래에 따로 기록했다.

신규 광고를 중지할 때에는 `DP_TNK_MODE`만 중지하고, 이미 시작한 광고의 지연 보상을 받도록 기존 App ID·App Key·콜백 비밀값은 유지한다. 콜백 수신은 신규 광고 진입 스위치와 별도로 동작한다. 비밀값 유출 시에는 별도 사고 대응으로 키를 교체하고 TNK와 미수신 건을 대조해야 한다.

### 발급된 App ID의 저장과 전달

36자 UUID는 하이픈과 대소문자를 포함한 발급값 그대로 TNK 광고 URL의 `app_id`에 전달한다. 닥터펫 D1의 32자 `placement` 열에는 UUID의 16바이트를 `~`와 22자 base64url 문자열로 저장한다. 기존 1–32자 매체 ID는 종전 저장값을 그대로 사용한다. 콜백 본문의 `app_id`는 사용자가 참여한 광고 캠페인의 ID다.

### 관리자 테스트

TNK 매체 관리자에서 테스트용 콜백 URL과 테스트용 회원 ID를 입력할 수 있을 때 다음 순서로 수신을 확인한다.

1. Worker에 발급된 매체 App ID·App Key, 별도 콜백 비밀값, 정책 버전, `DB`를 설정한다. 신규 광고 송출 스위치와 무관하게 진단 통지를 받을 수 있다.
2. 점검용 URL의 경로를 `/api/rewards/tnk/callback-test/<비밀값>`으로 설정하고, 테스트 회원 ID에는 `dp_qa_tnk_dashboard`를 입력한다. 35자 회원 ID 형식이 필요한 경우 닥터펫의 두 번째 진단 ID인 `dp_00000000000000000000000000000000`을 사용한다. 두 값은 닥터펫에서 예약한 ID이며, TNK 가이드는 `md_user_nm`을 매체가 지정하는 최대 256자의 사용자 ID로 정의한다.
3. TNK 관리자에서 테스트를 실행한다. 정상 수신의 HTTP 응답은 `200`, 본문의 `status`는 `TEST_RECEIVED`다. 닥터펫은 `dp_tnk_dashboard_test_receipts`에 매체, 거래 ID, 요청 지문, 수신 시각을 기록한다. 같은 통지의 재시도에는 `duplicate: true`를 반환한다. 같은 거래의 내용이 다르면 `409`, 진단용으로 지정하지 않은 ID에는 `403`을 반환한다.
4. TNK 관리자 처리 결과와 D1 진단 수신 건을 대조한다. 관리자 화면이 자체 관리 URL 하나만 지원하면 진단이 끝난 뒤 실제 적립 URL `/api/rewards/tnk/callback/<비밀값>`으로 복구한 것을 확인하고 이용자 광고를 연다. 실제 적립 경로는 두 진단 ID를 거부한다.

2026-12-07 TNK 대시보드가 실제 전송한 진단 요청이 v261에 도착했다. 요청에는 `pay_amt=1.0`과 `pay_cnt=1`이 있었고 `actn_id`는 생략됐다. v261은 정수 문자열 금액과 광고 행동 코드가 모두 있어야 요청을 처리했으므로 HTTP 400을 반환했다. 이 시도의 보호자 포인트 적립은 0건이다. 진단 결과는 수정 버전에 같은 대시보드 테스트를 실행해 받은 HTTP 응답과 D1 진단 수신 건으로 확인한다.

관리자 테스트는 광고 조회·완료·회원 적립과 별도로 기록한다. 테스트 경로의 수신은 `0032_tnk_dashboard_test_receipts.sql`이 추가한 전용 테이블에만 저장한다. 운영 송출 검증은 승인된 매체에서 광고가 실제로 표시되는지 확인하고, TNK가 허용한 캠페인의 완료 통지 및 보호자 포인트 기록을 대조한다.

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

1. TNK 대시보드에서 닥터펫 WEB 매체의 승인·게시 상태, 포인트 단위와 환산율을 확인한다.
2. 관리자 테스트를 수행하고 그 결과를 기록한다. 실제 적립용 URL을 확인한 뒤 승인된 참여자에게 광고 진입을 연다.
3. 보호자 건강관리실에서 광고 목록을 열고 노출된 캠페인을 확인한다. 동일 보호자가 TNK가 허용한 테스트 광고를 완료하면 TNK 통지의 지급 포인트와 동일 보호자 원장의 거래 금액을 대조한다.
4. 테스트 결과, 유상 매출, 병원 현금 정산은 각각의 근거로 확인한다. 취소 처리와 브라우저별 제한은 TNK에서 확인된 범위를 기록한다.

## 검증 범위

`node --test tests/tnk-rewards.test.mjs tests/guardian-rewards-ui.test.mjs tests/tnk-router-integration.test.mjs`가 핵심 검사다. 실제 Node SQLite로 트랜잭션과 롤백, 동시 재전송, 타 보호자 차단, 잘못된 출처·동의·금액·크기, 미설정 상태를 실행한다. Cloudflare가 제공하는 MD5 WebCrypto만 Node에서 테스트용으로 대응한다. 이 검사는 실제 TNK 광고 송출이나 운영 사용자 참여의 증거가 아니다.

## 공식 근거

- WEB: https://github.com/tnkfactory/web_offerwall_api/blob/main/docs/index.md
- 소개서: https://cdn1.tnkfactory.com/tnk_product_introduction_iad.pdf
- Cloudflare D1 batch: https://developers.cloudflare.com/d1/worker-api/d1-database/
- Cloudflare MD5 WebCrypto: https://developers.cloudflare.com/workers/runtime-apis/web-crypto/

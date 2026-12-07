# 닥터펫 보호자용 앱팡 NAS 모바일 WEB 테스트

기존에 인증된 보호자 한 방에서 앱팡 테스트 광고를 열고, NAS 콜백이 전달한 테스트 적립을 확인하는 코드입니다. 앱팡 진입 주소는 `https://ow.appang.kr/oww`이며 서버가 항상 `tm=1`을 붙입니다. 보호자는 참여 전에 앱팡에 전송할 정보를 확인하고 동의합니다. [NAS WEB 공식 가이드](https://github.com/mafin-global/nas-web-offerwall)

2026년 12월 7일 16시 50분(한국 시간)에 운영 Worker v264를 배포했습니다. 소스 커밋은 `31fcf6ed20709d0f924edb9a2094638fe4c2d171`입니다. 전체 자동 테스트 336건이 통과했습니다. 이 시점에는 NAS 개발자 계정 승인을 기다리고 있으며 앱팡 매체 키는 발급 전입니다. 배포 직후 앱팡 테스트 참여 방, 콜백 영수증, 적립 내역은 각각 0건이었습니다.

## 보호자 참여

1. 운영자는 NAS 포털에서 닥터펫 매체에 발급한 32자 앱 키와 보상형 콜백 설정을 확인합니다. Worker에 `DP_APPANG_APP_KEY`, 비공개 콜백용 `DP_APPANG_CALLBACK_SECRET`, 별도의 초대용 `DP_APPANG_PILOT_TOKEN`, 초대 종료 시각 `DP_APPANG_PILOT_UNTIL`을 설정합니다. 두 비공개 값은 각각 독립적으로 생성한 64자리 소문자 16진수이며, 종료 시각은 밀리초 단위 Unix 시간입니다. 초대는 남은 시간이 24시간 이내일 때 유효합니다. [NAS 매체 포털](https://www.appang.kr/)
2. 운영자는 지정된 보호자에게 `/care/appang-test/`의 초대 링크를 전달합니다. 보호자는 같은 브라우저에서 본인의 기존 닥터펫 보호자 방에 접속합니다. 서버는 이 방의 병원·클리닉·방 일치 여부를 확인합니다. TNK 테스트에 등록된 방 한 개를 재사용하며, 앱팡 초대와 만료 시각은 별도로 관리합니다.
3. 보호자 화면은 `GET /api/direct-care/chat/rewards/appang/status`로 이용 가능 여부를 확인합니다. 보호자가 동의하면 `POST /api/direct-care/chat/rewards/appang/launch`에 `{"provider":"appang","consent":true}`를 보냅니다. 두 요청 모두 기존 방 세션과 앱팡 전용 `X-DrPet-Appang-Pilot` 헤더를 사용합니다.
4. 서버는 방당 앱팡 전용 난수 식별자를 저장하고 NAS에서 요구하는 `uid`와 `ud`에 같은 값을 넣습니다. 브라우저는 허용된 모바일 WEB 주소와 `tm=1`을 다시 검사한 뒤 광고 링크를 표시합니다. 보호자가 방으로 돌아오면 최근 앱팡 테스트 적립을 확인할 수 있습니다.

## 테스트 콜백

NAS 보상형 콜백 URL로 Worker의 HTTPS 경로 `/api/rewards/appang/callback-test/<비공개값>`을 등록합니다. 다음 다섯 쌍을 쿼리에 넣으며 대괄호를 유지합니다. 실제 등록 URL에는 비공개값이 들어갑니다.

| 쿼리 | NAS 치환값 | 저장·검증 용도 |
| --- | --- | --- |
| `sid` | `[SEQ_ID]` | 거래의 고유 ID와 재전송 검증 |
| `ud` | `[USER_DATA]` | 등록된 앱팡 테스트 참여자와 방 확인 |
| `p` | `[PRICE]` | 매체 수익금 필드 원 단위 기록 |
| `r` | `[REWARD]` | 테스트용 보호자 포인트 기록 |
| `ai` | `[AD_ID]` | 방별 동일 광고 중복 적립 방지 |

이 경로는 비공개 URL 값으로 접근을 검증합니다. 공개 NAS WEB 규격에는 별도의 콜백 서명 필드가 명시되어 있지 않습니다. Worker는 입력 수량을 정수로 정확하게 검증하고, 테스트 영수증과 적립 내역을 D1에 함께 기록합니다. 같은 거래를 같은 내용으로 다시 받으면 이미 기록한 결과에 대해 HTTP 200을 반환합니다. 충돌하는 거래는 HTTP 409로 처리합니다. 장부 `dp_appang_pilot_receipts`와 `dp_appang_pilot_points`는 앱팡 테스트 전용입니다. [NAS WEB 콜백 규격](https://github.com/mafin-global/nas-web-offerwall)

## 소스 적용과 검증

이 디렉터리는 운영 Worker v263 커밋 `d76784ed57570f4c79e76d25fc9e30ea50c1537b`에 적용하는 증분 소스입니다. 독립 URL 생성기는 여기서 `node --test appang-web.test.mjs`로 검증할 수 있습니다. 통합 테스트는 같은 버전의 전체 Worker에서 Node.js 24로 실행합니다.

1. 아래 명령에서 `mirror`에는 이 디렉터리의 절대 경로를 지정합니다. Worker 체크아웃 루트에서 패치 적용 가능 여부를 확인합니다.

   ```sh
   git apply --check "$mirror/operating-worker-wiring.patch"
   git apply "$mirror/operating-worker-wiring.patch"
   cp "$mirror/appang-web.mjs" "$mirror/appang-rewards.mjs" "$mirror/appang-callback.mjs" "$mirror/guardian-appang-ui.mjs" .
   cp "$mirror/drizzle/0034_appang_guardian_pilot.sql" drizzle/
   cp "$mirror/tests/"appang-*.test.mjs tests/
   ```

2. 패치는 기존 라우터와 보호자 UI, 빌드 스크립트, Drizzle 저널 및 보호자 라우트 통합 테스트를 갱신합니다. 실제 D1에는 기존 마이그레이션에 이어 0034를 적용합니다. SQL 테스트는 메모리 SQLite에서 실행합니다.

   ```sh
   node --test tests/appang-*.test.mjs tests/tnk-router-integration.test.mjs
   ```

3. 실제 광고 송출과 적립은 발급된 앱 키로 보호자 모바일 브라우저에서 광고를 열고, NAS가 보낸 콜백의 테스트 적립과 방 화면에 표시되는 값을 대조해 확인합니다.

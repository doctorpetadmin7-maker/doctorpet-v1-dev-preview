# 닥터펫 TNK WEB 오퍼월

보호자 건강관리실에서 동의한 이용자가 TNK 광고를 열면 같은 보호자 방의 포인트 원장에 참여 결과가 기록됩니다. TNK 대시보드가 발급한 36자 App ID의 하이픈을 보존합니다. 운영 서버 v263의 배포 성공 기록과 소스 커밋을 확인했습니다. TNK 관리자가 발신한 테스트가 HTTP 200으로 성공했고, 같은 거래 ID와 요청 지문을 D1 진단 수신표에서 확인했습니다. 진단 포인트 1점이 전달됐으며 보호자 포인트 적립은 0건입니다.

| 확인 항목 | 확인할 기록 |
| --- | --- |
| 배포 | 운영 버전과 소스 커밋 |
| 관리자 콜백 테스트 | TNK 관리자 실행 결과와 닥터펫 진단 수신 기록 |
| 실제 광고 송출 | 닥터펫 매체에서 이용자에게 표시된 TNK 광고 |
| 적립 | 캠페인 완료 후 TNK 원거래와 동일 보호자의 포인트 원장 |

TNK 관리자에서 실제 보낸 요청은 v261에 도착했으며, 당시 응답은 HTTP 400이었습니다. v262는 원 단위 금액 `1`, `1.0`, `1.000`을 같은 1원으로 처리합니다. 실제 소수 금액을 반올림하지 않습니다. 관리자 테스트에서는 `actn_id` 생략을 허용하고, 실제 적립 경로에서는 이 필드를 확인합니다.

관리자 테스트는 전용 URL과 예약 ID를 사용합니다. 테스트 전용 D1 테이블에 통지를 기록합니다. 테스트 완료 뒤 실제 콜백 URL을 확인하고 보호자에게 광고를 엽니다. 지급 포인트는 TNK의 `pay_pnt`를 따릅니다. 병원 현금 배분은 제휴 조건을 확인한 후 처리합니다.

## 휴대폰 테스트

TNK 대시보드에서 닥터펫 매체 상태 `TEST`와 광고비 100원당 35포인트 설정의 저장을 확인했습니다. 공식 테스트 목록에는 `(7) Tnk Reward Test (Web)`과 `참여하면 100 포인트`가 표시됐습니다. 일반 데스크톱에서 직접 접속하면 TNK가 모바일 접속을 요청하는 오류 `#13`을 반환합니다.

모바일 테스트는 일반 광고 진입을 닫은 상태에서 초대를 받은 보호자 방 한 곳을 대상으로 합니다. 인증된 보호자가 동의하면 오퍼월을 열 수 있습니다. 시험 중에는 TNK 자체 관리 URL에 테스트 수신 경로를 사용합니다. 공식 테스트 광고의 통지는 `drizzle/0033_tnk_guardian_pilot.sql`의 테스트 포인트 원장에 기록합니다. 운영 확인 기록의 `mobileTestCampaignShown`, `officialTestParticipationVerified`, `pilotTestPointsVerified`는 각각 휴대폰에서의 광고 노출, 참여 완료, 지급 통지와 테스트 원장 대조의 확인 여부입니다.


## 코드와 검증

`tnk-rewards.mjs`와 `guardian-rewards-ui.mjs`는 보호자 진입·콜백 처리와 화면 코드입니다. `drizzle/0031_tnk_rewards.sql`은 참여자와 원장, `0032_tnk_dashboard_test_receipts.sql`은 관리자 테스트 수신을 담당합니다. `0015_guest_room_store.sql`은 기존 보호자 방 스키마입니다.

아래 테스트는 Node 24의 SQLite를 사용합니다.

```sh
node --test guardian-rewards/tnk-runtime/tests/tnk-rewards.test.mjs guardian-rewards/tnk-runtime/tests/guardian-rewards-ui.test.mjs guardian-rewards/tnk-runtime/tests/tnk-mobile-pilot.test.mjs
```

`operating-worker-wiring.patch`는 기존 운영 Worker 커밋 `168d41d6ca05fbb31094eafefb0b4e94353d9941`에 추가한 빌드·라우터·인증 연결과 해당 라우터 테스트입니다. 전체 Worker에서 라우터 테스트를 실행하려면 이 패치와 위 파일이 필요합니다.

[설정 및 개통 절차](TNK-INTEGRATION.md) · [운영 확인 기록](deployment-evidence.json) · [공개 준비 상태](https://doctorpet-clinic-pair-trial.suppoess77.chatgpt.site/api/rewards/tnk/status)

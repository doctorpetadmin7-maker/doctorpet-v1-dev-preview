# DEV: 본인 방 → 저장된 적립 상태 조회

기존 own-room-status-dev의 인증·상태 계약을 유지하고 역할과 본인 방을 서버에서 확정합니다. Browser 입력은 방 ID로 제한하고 반드시 승인된 DEV 이용자인지 확인합니다. 기존 completion-accounting-review의 실제 상태 함수에서 원장 본인 완료와 연결 보호자 완료를 분리합니다. 수의사/기업은 본인 완료만. 권한·연결이 없는 곳은 0으로 꾸미지 않고 not-connected입니다. 기존 실제 서버/화면에는 연결하지 않습니다.

원장 격리 D1 읽기만 제공합니다. 기존 write adapter/schema는 그대로 사용합니다. 승인된 별도 시험 binding, 원장 TEST 지면, 공식 캠페인이 없으면 reader 구성 자체가 실패합니다. 기존 canonical 시험 영수증은 진단으로도 생성될 수 있으므로 ownerTrial(시험 전용)로만 분리하고 실제 광고 완료나 정산으로 환산하지 않습니다. 본인·병원·방·지면·캠페인·100P를 동시에 대조합니다.

Connected role reader는 공급사/지면/거래번호 확인과 중복 방지가 이미 완료된 사실만 읽는 내부 서버 어댑터입니다. 권한/연결/완료 증빙 불명은 null. 선택되지 않은 reader는 호출되지 않습니다. 이 구조 자체에 신규 writer, 지급, launch, 운영 binding 연결은 없습니다. 직접 소개 보상과 비율을 새로 설정하지 않습니다.

Node 24: node --test guardian-rewards/own-room-recorded-status-review/bridge.test.mjs. 세 번째 검사는 기존 dev/tnk-owner-d1-ledger-review-20261207 브랜치의 ledger.mjs 절대 file URL을 OWNER_TNK_LEDGER_MODULE로, 0001_owner_tnk_dev.sql 파일 내용을 OWNER_TNK_TEST_MIGRATION으로 지정하면 기존 writer 중복 처리와 실제 격리 SQLite 조회까지 검증합니다. 실제 TNK 참여/운영 인증은 이 테스트에 포함되지 않습니다.

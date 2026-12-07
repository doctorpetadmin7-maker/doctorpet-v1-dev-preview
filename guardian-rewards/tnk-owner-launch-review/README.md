# 원장방 TNK 독립 시험 연결 검수

운영 배포 또는 실제 광고 연동이 아닌 개발 검수본입니다. 승인된 원장과 자기 병원방을 서버 측에서 검증하고, 분리된 TNK WEB TEST 지면과 전용 통지가 준비된 경우만 공식 목록 URL을 구성합니다. 현재 지면 발급·통지·실기기 결과는 미확인입니다.

- `authenticate`, `isAllowedDevActor`, `authorizeOwnRoom`은 기존 원장 인증·활성 상태·방 권한의 실제 서버 결과에 연결해야 합니다.
- `getOrCreateOpaqueSubject`는 원장/병원/TEST 지면 전용 임의 ID를 별도 시험 저장소에서 관리해야 합니다. 외부에는 매체 ID와 임의 ID 외에 보내지 않습니다.
- 보호자 지면, 일반 공개, 현금 지급, 기존 회원 데이터는 그대로 둡니다. 보상 지급이나 콜백은 이 모듈에 없습니다.
- `node --test owner-tnk-test-launch.test.mjs`

# TNK 운영 연결본

기존 검토용 `tnk-integration-review`에서 실제 보호자 건강관리실 Worker 연결로 진행한 변경본입니다. 코드는 운영 서버 v260에 배포했으며, 실제 TNK 키가 설정되지 않아 광고 송출은 아직 열리지 않았습니다.

- 운영 source commit: `9b04bf6aa38dc072188e385f76d867b19a8c15f3`
- 기존 인증·동의 → 불투명 참여 토큰 → TNK WEB URL → 비밀 콜백 경로 및 MD5 → D1 거래·포인트·병원 귀속 저장.
- 동일 통지는 한 번만 적립하며, 정상 저장 후 200을 응답합니다. 광고 중지 후 지연 적립 통지를 계속 처리합니다.
- `pay_pnt` 전액을 적립합니다. 병원 현금 배분은 승인 대기 기록이며 출금/사용/교환 기능은 포함하지 않습니다.
- 준비 상태: [운영 상태](https://doctorpet-clinic-pair-trial.suppoess77.chatgpt.site/api/rewards/tnk/status)

## 파일

`tnk-rewards.mjs`와 `guardian-rewards-ui.mjs`는 실제 배포된 모듈입니다. `drizzle/0031_tnk_rewards.sql`은 운영에 추가한 스키마이며 `0015_guest_room_store.sql`은 테스트를 재현하기 위한 기존 방 스키마입니다. `operating-worker-wiring.patch`는 canonical baseline `168d41d6ca05fbb31094eafefb0b4e94353d9941`에 대한 기존 라우터·클라이언트·빌드 연결 변경입니다. 이것은 단독 배포 번들이 아니며 기존 닥터펫 인증과 Worker가 필요합니다.

실행 가능한 독립 검사:

```sh
node --test guardian-rewards/tnk-runtime/tests/tnk-rewards.test.mjs guardian-rewards/tnk-runtime/tests/guardian-rewards-ui.test.mjs
```

Node 24의 SQLite를 사용합니다. 별도 테스트 key와 합성 데이터만 사용하며 TNK 네트워크 호출은 하지 않습니다. canonical에서 인증 라우터와 관련 회귀까지 포함한 39개 검사를 통과했습니다. [설정·개통 절차](TNK-INTEGRATION.md)와 [검증 범위](deployment-evidence.json)를 참고하세요.

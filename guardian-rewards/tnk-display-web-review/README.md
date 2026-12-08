# 닥터펫 보호자 혜택 목록 · TNK Display 배너 DEV 검수

TNK 오퍼월과 별개인 비보상형 TNK PUB Display입니다. 보호자 혜택 목록에 시험용 스폰서 배너 한 자리만 검수합니다. 상담·예약·채팅에는 추가하지 않습니다. 전면 광고, 보상, 적립 통지, 자동 재시도, 운영 연동과 신규 트래픽은 없습니다. `preview.html`은 위치 검수용이며 외부 통신을 차단합니다. 실사이트 화면이 아닙니다.

공식 [TNK PUB 인벤토리](https://tnkfactory.github.io/display_ad/inventory)와 [Web SDK 문서](https://github.com/tnkfactory/android-sdk/blob/master/tnkad_web_sdk_manual.md): 퍼블리셔 인벤토리에서 WEB과 정확한 도메인을 등록하고, 별도의 배너 Placement를 TEST 상태로 저장해 발급받은 인벤토리 ID와 placement 이름을 사용합니다. SDK는 DEV로 지정하고, 문서의 E4 조건상 등록된 시험 기기의 실제 ADID를 함께 전달해야 합니다. 공급사 화면에서 검증된 Inventory/TEST Placement 및 등록 기기는 현재 없습니다. 오퍼월 App Key·지면이나 공개 예시 ID를 사용하지 않습니다.

실제 승인 후에도 공식 SDK는 보호자 데이터가 없는 별도 QA 프레임에서만 실행합니다. 테스트 담당자의 명시적 동의와 실제 시험 기기 등록 확인을 서버에서 검증합니다. 의료 정보, 회원 ID, 연락처, 인증정보는 공급사로 전달하지 않고, QA 광고 ID를 로그나 영구 저장에 남기지 않습니다. 이 검수 폴더에는 다운로드 또는 네트워크 요청 함수가 없으며, 로더를 삽입하는 테스트만 진행합니다. 공급사 소재, 노출, 클릭, 단가, 정산은 미확인입니다.

`node --test guardian-rewards/tnk-display-web-review/banner.test.mjs`

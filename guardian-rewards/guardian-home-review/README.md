# 보호자 건강관리실 TNK 테스트

25시동물병원 보호자 링크의 첫 화면에서 TNK 테스트 광고에 참여하는 소스입니다. 참여자는 본인에게 연결된 보호자 방을 확인하고 동의한 뒤 모바일에서 광고를 엽니다. 포인트는 TNK가 참여 결과를 전송하면 조회할 수 있습니다.

| 배포 소스 | 패치 기준 커밋 | 적용 결과 |
| --- | --- | --- |
| 운영 Worker (`canonical-worker.patch`) | `31fcf6ed20709d0f924edb9a2094638fe4c2d171` | v267 · `d3684a942c7c191e0f371de205fbbac55d16b2cc` |
| 보호자 사이트 (`canonical-guardian-site.patch`) | `a7cc5082c4054da8c0d9327564a0936aabe81773` | v502 · `a05fd86001660b052a88ed2f966e9d92b9e0fe9a` |

원본의 각 기준 커밋에서 해당 파일에 `git apply`를 실행하면 빌드 연결과 테스트를 포함한 변경을 재현할 수 있습니다. 이 폴더에는 Worker의 보호자 화면과 관련 회귀 테스트도 담겨 있습니다.

```sh
node --test guardian-rewards/guardian-home-review/guardian-reward-home.test.mjs
```

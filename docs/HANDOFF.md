# HANDOFF — 역할 · 현재 상태 · 다음 담당

> 새 세션을 시작하면 **`git pull` → [`docs/SPEC.md`](SPEC.md) → 이 파일** 순서로 읽어 주세요.
> 마지막 갱신: 2026-12-23 (KST)

## 역할 분담

| 담당 | 맡는 일 | 하지 않는 일 |
| --- | --- | --- |
| **유정님** | 기획 · 디자인 · 최종 결정 (모드 우선순위, 슬롯·뽑기·프레임 시안, 요금제·가격, 외부 공개 범위) | 직접 배포·코딩 |
| **Claude** | 기능 개발 · 리팩토링 · UI 구현 · 애니메이션 · PR 작성 | Cloudflare 배포·비밀값 관리, 유정님 결정을 대신 확정 |
| **피노** | 기획 정리 · 백엔드/호스팅 배포 · E2E 테스트 · 문서 동기화 · 모니터링 | 유정님 결정을 대신 확정, 디자인 최종안 임의 변경 |

## 라이브 상태 요약 (2026-12-23 기준)

- 프론트엔드: https://yeoris.github.io/Event/ — HTTP 200
- 백엔드: https://lucky-4cut-worker.lucky4cut-yeoris.workers.dev/health — `{"ok":true,"storage":"kv"}`
- 저장소: `yeoris/Event` `main` — 최신 기능 커밋 `e310630` (2026-12-23)

### 상태 표

| 상태 | 항목 | 담당 | 비고 |
| --- | --- | --- | --- |
| ✅ 완료 | `yeoris/Event` GitHub Pages 최초 배포 | 피노 | 2026-12-22, `5b01516` |
| ✅ 완료 | Cloudflare Worker + KV (`lucky-4cut-worker`) 실배포 | 피노 | 2026-12-23, `e310630` |
| ✅ 완료 | 3× HD JPG 90% 업그레이드 (`720×2040` / `1020×1404`) | 피노 | 2026-12-23, `e310630` |
| ✅ 완료 | 내장 QR 엔진 연동 · 실제 QR → 12시간 자동 삭제 다운로드 페이지 | 피노 | 2026-12-23, 라이브 E2E 통과 |
| ✅ 완료 | 공동 작업실 문서 체계 (`CLAUDE.md`, `docs/*`, 이슈 템플릿) | 피노 | 2026-12-23 |
| ⏳ 대기 | 슬롯머신 · 제품뽑기 최종 디자인 반영 | 유정님 → Claude | 유정님 시안 오면 착수 (현재는 프로토타입 시안만) |
| ⏳ 대기 | 이벤트 한정 프레임 슬롯 | 유정님 → Claude | `✦ 이벤트 한정 (예정)` 자리만 있음 |
| ⏳ 대기 | 요금제(무료/라이트/브랜딩) 구현 · 가격 확정 | 유정님 → Claude | 개념만 확정, 가격·결제 미정 |
| ⏳ 대기 | 실제 상용 웹/앱 확장 | 유정님 결정 → Claude | 후보: React/Next.js+Cloudflare, Flutter/React Native |
| 🔄 진행 중 | 저장소·문서 동기화 모니터링 | 피노 | 새 커밋·PR·이슈 확인 시 문서 갱신 |

## Claude 할 일

- [ ] (매 세션) `git pull` → `docs/SPEC.md` · `docs/HANDOFF.md` 확인
- [ ] 유정님의 슬롯머신 · 제품뽑기 최종 디자인 시안 반영 — 브랜치/PR로 올리고 `docs/HANDOFF.md` · `docs/CHANGELOG.md` 갱신
- [ ] 이벤트 한정 프레임 슬롯 확장 (기간 한정 프레임을 쉽게 추가할 수 있는 구조로)
- [ ] 라이브 4컷 흐름(블러 뷰파인더 → 방향 선택 → 촬영 → 3× HD JPEG → QR → 90초 리셋)을 깨지 않도록 회귀 확인
- [ ] Worker API 계약(`/api/upload` · `/dl/:id` · `/img/:id.jpg` · `/health`)을 바꿀 땐 `index.html` · `worker/` · 문서를 함께 갱신

## 피노 할 일

- [ ] 저장소 새 커밋 · PR 확인 후 `docs/HANDOFF.md` · `docs/CHANGELOG.md` · `docs/SPEC.md` 동기화
- [ ] Worker/KV · Pages 헬스체크 및 라이브 E2E 재검증 (업로드 → QR 링크 → 다운로드 → 테스트 키 삭제)
- [ ] 유정님 결정·시안이 들어오면 `docs/SPEC.md`에 반영하고 Claude용 작업 티켓 정리
- [ ] Cloudflare 토큰·계정은 vault에서만 관리 (저장소·문서·로그에 값 남기지 않기)
- [ ] 배포가 필요하면 PR 확인 후 `wrangler deploy` / GitHub Pages 반영

## 유정님 확인 대기

- [ ] **슬롯머신 · 제품뽑기 최종 디자인 시안** — 현재 저장소에는 4컷 포토부스만 구현되어 있음
- [ ] **요금제 가격 · 결제 방식** — 무료(광고형) / 라이트(하루 무광고) / 브랜딩(커스텀): 각각 얼마·어떻게 결제?
- [ ] **이벤트 한정 프레임** — 디자인 · 공개 기간 · 교체 방법
- [ ] **실제 상용 웹/앱 확장 방향** — 웹 키오스크(React/Next.js + Cloudflare) vs iOS·Android 앱(Flutter / React Native)

## 인수인계 메모 템플릿

새 작업을 맡기거나 바통을 넘길 때 아래를 복사해 PR 본문 · 이슈 · 이 문서에 붙여 주세요.
(GitHub 이슈용 양식: [`.github/ISSUE_TEMPLATE/handoff.md`](../.github/ISSUE_TEMPLATE/handoff.md))

```md
### [날짜] [작업 이름]
- 담당: Claude / 피노 / 유정님
- 상태: 요청 / 진행 중 / 리뷰 대기 / 완료
- 관련 파일: (예: index.html, worker/src/index.js)
- 변경·결정 내용:
- 완료 기준:
- 다음 담당: (누구에게 무엇을)
- 참고: (커밋 SHA, 라이브 URL, 스크린샷 경로)
```

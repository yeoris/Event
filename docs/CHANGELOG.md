# CHANGELOG — 검증된 마일스톤

최신이 위. 날짜는 KST(Asia/Seoul) 기준이며, 실제로 배포·검증한 것만 기록합니다.

## 2026-12-23

- Cloudflare Worker + KV (`lucky-4cut-worker`) 실배포 — `https://lucky-4cut-worker.lucky4cut-yeoris.workers.dev`, KV `PHOTOS` 12시간 TTL(`expirationTtl: 43200`) (`e310630`).
- 3× HD JPG 90% 업그레이드 — 세로 `720×2040` / 가로 `1020×1404`, `image/jpeg` 품질 `0.90` (`e310630`).
- 내장 QR 코드 엔진(`qrcode-generator` v1.4.4) 연동 및 라이브 E2E 통과 — 실제 업로드 → QR → `/dl/:id` 다운로드 페이지 → `lucky-4cut.jpg` 저장 확인 (`e310630`).
- KV 기반 12시간 자동 삭제 Worker + 실제 스캔 QR 코드 구현 (`e3ed01c`).
- 공동 작업실 문서 체계 구축 — `CLAUDE.md`, `docs/SPEC.md`, `docs/HANDOFF.md`, `docs/CHANGELOG.md`, `.github/ISSUE_TEMPLATE/handoff.md`.

## 2026-12-22

- `yeoris/Event` GitHub Pages 최초 배포 (`5b01516`) — `https://yeoris.github.io/Event/` 라이브, 실시간 4컷 카메라 프로토타입 (`index.html`).

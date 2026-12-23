# SPEC — 럭키 키오스크 스튜디오 (Lucky Kiosk Studio)

> 통합 제품 스펙. 지금까지 확정된 기획·기능 사양을 한곳에 모은 기준서입니다.
> 마지막 갱신: 2026-12-23 (KST) · 구현 상태는 [`docs/HANDOFF.md`](HANDOFF.md), 변경 이력은 [`docs/CHANGELOG.md`](CHANGELOG.md) 참고.

## 1. 개요

**럭키 키오스크 스튜디오**는 태블릿·전광판·키오스크에서 바로 켜서 쓰는 이벤트용 웹앱입니다.
브랜드·행사장에서 부스 운영에 쓸 수 있는 **3가지 모드**와 **3단계 요금제** 개념으로 기획되어 있고, 현재 저장소(`yeoris/Event`)에는 그중 **4컷 포토부스 + QR**이 실제 웹앱으로 구현·배포되어 있습니다.

- **저장소**: `yeoris/Event` (public)
- **프론트엔드**: https://yeoris.github.io/Event/ (GitHub Pages, `index.html`)
- **백엔드**: https://lucky-4cut-worker.lucky4cut-yeoris.workers.dev (Cloudflare Worker + Workers KV)

## 2. 3가지 모드

| 모드 | 내용 | 현재 상태 |
| --- | --- | --- |
| **슬롯머신** | 3D 슬롯머신. 레버를 당기면 3단 릴이 강약 있게 돌다 감속해 멈추고, 당첨 시 상품이 하단 배출구로 떨어지며 "축하합니다! OOO 당첨!" 팝업 + 컨페티. 블러쉬 핑크 / 모브 로즈 두 톤. | 프로토타입 시안만 (저장소 밖 피클 미니앱). 최종 디자인은 유정님이 준비 중 → 저장소 반영 대기 |
| **제품뽑기** | 인형뽑기 스타일. 좌우 이동 + `GRAB!` 버튼으로 집게를 내려 경품을 획득. | 프로토타입 시안만. 최종 디자인 대기 |
| **4컷 포토부스 + QR** | 실시간 카메라로 4장을 순차 촬영해 프레임으로 합성하고, QR로 휴대폰에 사진 전달(12시간 후 자동 삭제). | **LIVE** — `index.html` + Cloudflare Worker/KV |

## 3. 요금제 개념 (3단계 · 개념 확정, 가격·구현 미정)

| 요금제 | 내용 |
| --- | --- |
| **무료 (광고형)** | 광고가 표시되는 무료 버전. 이벤트·프로모션에서 여러 명이 무료로 사용. (시안: 화면 하단 광고 배너 `FREE PLAN`) |
| **라이트 (하루 무광고)** | 광고 없이 하루 이용하는 유료 버전. |
| **브랜딩 (커스텀)** | 브랜드명·로고·컬러 등 브랜딩을 적용하는 버전. (시안: 브랜드명 변경 시 슬롯 상단 네온 사인에 반영) |

- 가격·결제 방식·이용 시간 제한 구현은 **미정** → `docs/HANDOFF.md`의 `유정님 확인 대기` 참고.

## 4. 확정된 4컷 키오스크 사양 (LIVE)

### 4.1 사용자 흐름

1. **진입** — 카메라 뷰파인더는 **블러 처리**된 상태로 뜬다. 상단에 원형 타이머 칩 **3초 / 5초 / 7초**(기본 3초), 하단에는 **세로형**·**가로형** 프레임 예시 두 장이 동시에 보인다.
2. **방향 선택** — `세로형 (1열)` 또는 `가로형 (2열)` 버튼을 누르면 블러가 걷히고 실시간 카메라(`getUserMedia`)가 열린다. 하단은 선택한 방향의 프레임만 노출된다.
   - 세로형(1열): 가로 사진 4장을 위아래로 1열 정렬 (카메라 화면 비율 16:10)
   - 가로형(2열): 세로 사진 4장을 2열로 배치 (카메라 화면 비율 4:5)
3. **촬영** — 타이머 칩을 누르는 즉시 카운트가 시작되거나, 카메라 화면을 터치하면 자동 촬영이 시작된다. 카운트다운 숫자는 화면 중앙에 크게 불투명하게 표시되고, 셔터 플래시와 함께 **4컷을 순차적으로 자동 촬영**(각 컷 사이 약 0.65초)한다. 한 컷이 찍힐 때마다 하단 프레임에 **즉시 반영**된다.
4. **프레임** — 기본 3종 중 선택(기본값 체리레드):
   - `기본 · 체리레드` — 배경 `#AD1813`, 글자 `#FFFFFF`, 라벨 `LUCKY 4-CUT ♥`
   - `기본 · 블러쉬` — 배경 `#F3C8D0`, 글자 `#3A1F26`, 라벨 `BLUSH 4-CUT ♥`
   - `기본 · 클래식블랙` — 배경 `#1B1718`, 글자 `#FFF7F5`, 라벨 `CLASSIC 4-CUT`
   - `✦ 이벤트 한정 (예정)` — 기간 한정 이벤트 프레임용 비활성 슬롯 (추후 추가)
5. **완성·QR** — 4컷 촬영이 끝나면 합성 스트립과 함께 QR 패널이 뜬다. QR은 실제 스캔되는 코드로, 휴대폰으로 찍으면 12시간 자동 삭제 다운로드 페이지가 열린다. `기기 저장하기` 버튼으로 기기에도 바로 저장(JPEG)할 수 있다.
6. **90초 자동 리셋** — QR 표시와 동시에 90초 카운트다운이 시작되고, 0초가 되면 처음 화면으로 자동 복귀한다. `지금 처음 화면으로` 버튼으로 즉시 돌아갈 수도 있다.

### 4.2 해상도 · 파일 사양

| 항목 | 세로형 (1열) | 가로형 (2열) |
| --- | --- | --- |
| 카메라 크롭 | `1280×800` (16:10) | `960×1200` (4:5) |
| 합성 스트립 (3× HD) | `720×2040` | `1020×1404` |
| 내보내기 | `image/jpeg`, 품질 `0.90` | `image/jpeg`, 품질 `0.90` |
| 파일명 | `lucky-4cut.jpg` | `lucky-4cut.jpg` |

- 카메라 원본이 목표 해상도보다 작으면 원본 픽셀 폭에 맞춰 자동으로 캡한다.
- 전면 카메라 영상은 좌우 미러(자연스러운 셀카 방향)로 촬영된다.
- `index.html` 상수: `EXPORT_MIME = 'image/jpeg'`, `EXPORT_QUALITY = 0.90`.
- `기기 저장하기`와 Worker 업로드 모두 같은 JPEG 90% 결과물을 사용한다.

### 4.3 QR 코드

- **내장** `qrcode-generator` v1.4.4 (MIT, © Kazuhiko Arase) — CDN·인터넷 없이도 실제 스캔되는 QR을 생성한다. 여백(quiet zone) 4모듈, 고해상도 캔버스.
- 내장 라이브러리가 실패하는 예외 상황에만 `api.qrserver.com` QR 이미지로 대체한다.
- `UPLOAD_API_BASE`가 설정된 경우: 촬영본 JPEG를 `POST /api/upload`로 업로드 → 응답의 `url`(`/dl/{id}`)로 QR을 그린다.
  - 업로드 실패 시: `QR 다시 만들기` 버튼과 안내 문구가 뜨고, `기기 저장하기`는 그대로 동작한다.
- `UPLOAD_API_BASE`가 비어 있는 경우: 업로드하지 않고 `연동 대기 중 · 서버 주소 미설정` 배지를 표시하며, QR은 이벤트 페이지(`https://yeoris.github.io/Event/`)로 연결된다.

### 4.4 12시간 자동 삭제 다운로드

- 업로드된 사진은 Cloudflare Workers KV 네임스페이스 `PHOTOS`의 키 `img:{id}`(12자리 난수 base62)에 저장된다.
- **이중 안전장치**
  1. KV `expirationTtl: 43200` (43200초 = 정확히 12시간) → 만료 시 KV가 자동 삭제
  2. Worker가 응답 직전에 `metadata.expiresAt`을 확인해 만료됐으면 즉시 `delete` 후 `410 Gone`
- `/dl/:id` (한국어 모바일 페이지): 사진 미리보기 + **`사진 저장하기 (다운로드)`** 버튼 + `12시간 후 자동 삭제`·남은 시간 카운트다운. 만료·삭제된 링크는 "링크가 만료되었거나 삭제되었어요 (12시간 자동 삭제)" 안내를 보여 준다.
- `/img/:id.jpg?download=1` → `Content-Type: image/jpeg`, `Content-Disposition: attachment; filename="lucky-4cut.jpg"`.

## 5. 아키텍처 & 파일 맵

```
브라우저 (index.html · GitHub Pages, 단일 파일·빌드 없음)
  └ getUserMedia 실시간 카메라 → 4컷 캡처 → 3× HD 캔버스 합성 (JPEG 90%)
      → POST /api/upload
          → Cloudflare Worker (worker/src/index.js)
              → Workers KV PHOTOS · img:{id} · TTL 43200초
              ← { id, url, imageUrl, expiresAt }
      → 내장 qrcode-generator로 /dl/{id} QR 표시 → 90초 후 초기 화면
휴대폰 카메라로 QR 스캔
  → GET /dl/{id} (다운로드 페이지) → GET /img/{id}.jpg?download=1 (lucky-4cut.jpg)
```

### 파일 맵

| 경로 | 역할 |
| --- | --- |
| `index.html` | 4컷 키오스크 프론트엔드 전체 (HTML/CSS/JS + 내장 `qrcode-generator`). 상단 `UPLOAD_API_BASE`로 Worker 연결 |
| `worker/src/index.js` | Cloudflare Worker: `/api/upload`, `/dl/:id`, `/img/:id.(jpg\|png)`, `/health`, `/`(정보), CORS·용량 제한(10MB)·매직 바이트 검사 |
| `worker/wrangler.toml` | Worker 이름 `lucky-4cut-worker`, KV 바인딩 `PHOTOS`, `ALLOWED_ORIGIN`, `PUBLIC_BASE_URL` |
| `worker/package.json` | wrangler v4 스크립트 (`dev`, `deploy`, `dry-run`, `tail`) |
| `worker/README.md` | 백엔드 API·무료 한도·배포 순서·설정 메모 |
| `README.md` | 사용 방법·동작 방식 요약 |
| `CLAUDE.md` | Claude Code용 공동 작업실 규칙 (동기화 프로토콜) |
| `docs/SPEC.md` | 이 문서 — 통합 제품 스펙 |
| `docs/HANDOFF.md` | 역할 분담·현재 상태·할 일·인수인계 템플릿 |
| `docs/CHANGELOG.md` | 날짜별 검증된 마일스톤 |
| `.github/ISSUE_TEMPLATE/handoff.md` | 작업 요청·인수인계 이슈 템플릿 |

### Worker API 요약

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| `GET` | `/health` | 상태 확인 → `{ "ok": true, "storage": "kv", ... }` |
| `POST` | `/api/upload` | 사진(PNG/JPEG, 최대 10MB) 업로드 → `{ id, url, imageUrl, expiresAt }`. 원본 바이너리 / `multipart/form-data`(`image` 필드) / JSON `{ dataUrl }` 모두 지원 |
| `GET` | `/dl/:id` | 12시간 자동 삭제 안내 + 미리보기 + 다운로드 버튼 (한국어 모바일 페이지) |
| `GET` | `/img/:id.jpg` (또는 `.png`) | 저장된 사진. 저장된 매직 바이트에 맞는 `Content-Type`. `?download=1`이면 `attachment` |
| `GET` | `/` | API 안내 JSON |

- **CORS**: 기본 `*` (`ALLOWED_ORIGIN`으로 제한 가능). `https://yeoris.github.io`와 `http://localhost:*`는 항상 허용.
- **용량**: 업로드 최대 10MB (KV 값 최대 25MiB 이내).
- **무료 한도 참고** (Workers Free 플랜 KV, 신용카드 불필요): 저장 1GB / 읽기 100,000회·일 / 쓰기 1,000회·일 → 하루 약 1,000장 업로드 가능, 12시간마다 자동 삭제되어 누적되지 않음. 자세한 표는 `worker/README.md`.

## 6. 지금 라이브 vs 다음 계획

### ✅ 지금 라이브 (LIVE NOW)

- **4컷 실시간 카메라** — 블러 뷰파인더 → 세로형(1열)/가로형(2열) → 3/5/7초 원형 타이머 → 4컷 자동 촬영·즉시 하단 반영 → 기본 프레임 3종 → 90초 자동 리셋
- **3× HD JPG 90%** — 세로 `720×2040` / 가로 `1020×1404`, `image/jpeg` 품질 `0.90`
- **실제 QR 다운로드** — 내장 QR 엔진 → Cloudflare Worker + KV → 12시간 자동 삭제 `/dl/:id` 페이지 (2026-12-23 라이브 E2E 통과)

### 🔜 다음 계획 (PLANNED NEXT)

- **슬롯·뽑기 최종 디자인 반영** — 유정님 시안 전달 후 저장소(`yeoris/Event`)에 구현
- **프레임 이벤트 한정 슬롯** — 기간 한정 이벤트 프레임 추가
- **요금제(무료/라이트/브랜딩) 구현** — 광고 배너, 무광고 하루권, 브랜딩 커스텀
- **실제 상용 웹/앱 확장** — 후보: React/Next.js + Cloudflare (웹·키오스크), Flutter 또는 React Native(Expo) (iOS·Android 앱)

## 7. 디자인 무드 · 레퍼런스

- **슬롯·뽑기**: 3D 모노크롬 **블러쉬 핑크 · 모브 로즈** 톤 + **실버 크롬** 테두리, 어두운 전광판(`JACKPOT!`), 얇은 헤어라인 크롬 레일과 부드러운 스튜디오 조명. 과한 베벨·올드한 톤은 지양.
- **4컷 포토부스**: 레드 스티커 키오스크 감성(체리레드 기본 배경) + 블러쉬 · 클래식블랙 프레임.
- **레퍼런스** (유정님 제공 Pinterest): NYX '버터멜트' 3D 슬롯머신, 바닐라코 3D 핑크·크롬 인형뽑기, 킥플립 레드 스티커 키오스크 포토부스.
  - 원본 이미지 파일은 저장소에 포함되어 있지 않습니다.

## 8. 제약 · 비목표

- **R2 미사용** — 신용카드·결제수단 등록 없이 무료로 운영 (Workers Free + KV).
- **업로드 API 별도 인증 없음** — 링크가 공개되지 않도록 키오스크 URL을 함부로 공유하지 않는다. 필요하면 Cloudflare Access·WAF로 `/api/upload` 보호.
- **KV 최종 일관성(eventual consistency)** — 보통 수 초~최대 60초. 업로드 직후 다른 지역에서 잠깐 안 보일 수 있으나 사진은 12시간 유지된다.
- 로그인·결제·관리자 페이지·앱스토어 배포는 아직 범위 밖.
- **비밀값(API 토큰 등)은 저장소에 절대 커밋하지 않는다.**

# LUCKY 4-CUT ♥ Worker + Workers KV 백엔드

4컷 사진을 **Cloudflare Workers KV**에 저장하고, **12시간 뒤 자동 삭제**되는 다운로드 페이지와 QR 링크를 만들어 주는 백엔드입니다.
R2와 달리 **신용카드·결제수단 등록이 필요 없는 무료 구성**입니다. (Workers 무료 플랜 + KV 무료 한도)

`index.html`의 `UPLOAD_API_BASE`에 이 Worker 주소를 넣으면 키오스크에서 찍은 사진이 휴대폰으로 바로 다운로드됩니다.

## 제공 기능

| 메서드 | 경로 | 설명 |
| --- | --- | --- |
| `POST` | `/api/upload` | 사진(PNG/JPEG, 최대 10MB) 업로드 → `{ id, url, imageUrl, expiresAt }` 반환 |
| `GET` | `/img/:id.png` 또는 `/img/:id.jpg` | 저장된 사진(저장된 매직 바이트에 맞는 `Content-Type`). `?download=1` 이면 파일 다운로드(`attachment`, `lucky-4cut.jpg` 등) |
| `GET` | `/dl/:id` | 12시간 자동 삭제 안내 + 사진 미리보기 + **사진 저장하기 (다운로드)** 버튼이 있는 한국어 모바일 페이지 |
| `GET` | `/health` | `{ "ok": true }` 상태 확인 |

- 업로드 형식 3가지 모두 지원:
  - 원본 바이너리: `Content-Type: image/png` (또는 `image/jpeg`)
  - `multipart/form-data`: `image` 필드에 파일
  - JSON: `{ "dataUrl": "data:image/png;base64,..." }` (또는 `image/jpeg`)
- 저장: KV 네임스페이스 `PHOTOS`(바인딩 이름)의 `img:{id}` 키에 업로드된 원본 바이트(PNG/JPEG)를 저장합니다. (`id`는 12자리 난수 base62, 추측 불가)
- 응답의 `imageUrl`은 실제 저장 형식에 맞는 확장자(`.jpg` / `.png`)로 내려오며, 다운로드 페이지의 미리보기·버튼도 같은 확장자를 씁니다.
- **12시간 자동 삭제 (이중 안전장치)**
  1. KV에 `expirationTtl: 43200` (43200초 = 정확히 12시간)으로 저장 → KV가 만료 시점에 자동 삭제합니다. (별도 수명 주기 규칙 불필요)
  2. Worker도 응답 직전에 `metadata.expiresAt`을 확인해서, 만료됐으면 즉시 `delete` 후 `410 Gone`을 돌려줍니다.
- CORS: 기본 `*` 허용. `wrangler.toml`의 `ALLOWED_ORIGIN`으로 제한할 수 있고, `https://yeoris.github.io`와 `http://localhost:*`는 항상 허용됩니다.

## 무료 한도 참고 (신용카드 불필요)

| 항목 | Workers Free 플랜 KV 한도 |
| --- | --- |
| 저장 용량 | 1 GB (사진 1장 ~200KB면 수천 장, 12시간마다 자동 삭제되어 누적되지 않음) |
| 읽기 | 100,000회 / 일 (다운로드 페이지 1회 = 1~2회 읽기) |
| 쓰기 | 1,000회 / 일 (사진 1장 업로드 = 1회 쓰기 → 하루 약 1,000장) |
| 값 최대 크기 | 25 MiB (앱은 10MB로 제한) |
| 삭제 | 무료 |

## 현재 배포 상태

- Worker URL: `https://lucky-4cut-worker.lucky4cut-yeoris.workers.dev`
- `workers.dev` 서브도메인: `lucky4cut-yeoris`
- KV 네임스페이스 `PHOTOS`: `e5e82d8167a74777bd65810cd2852dbd` (2026-12-23 생성, `wrangler.toml`에 반영됨)
- 배포: `wrangler deploy` (v4.177.0, Version ID는 배포 로그 참고)

## 배포 순서 (참고 — 처음 세팅할 때, 약 3분)

### 1. 사전 준비

- Cloudflare 계정 (결제수단 등록 필요 없음)
- Node.js 22.19 이상 (wrangler 4 최신 버전 요구사항)

```bash
npx wrangler login
```

브라우저가 열리면 Cloudflare 계정으로 로그인·승인합니다.

### 2. KV 네임스페이스 만들기

```bash
npx wrangler kv namespace create PHOTOS
```

출력에 아래와 같은 블록이 나옵니다:

```toml
[[kv_namespaces]]
binding = "PHOTOS"
id = "a1b2c3d4e5f6..."
```

`worker/wrangler.toml`에 실제 KV id(`e5e82d8167a74777bd65810cd2852dbd`)가 이미 들어 있습니다. 새로 다시 만들 때만 위 id를 교체하세요.

```toml
[[kv_namespaces]]
binding = "PHOTOS"
id = "a1b2c3d4e5f6..."
```

> 대시보드에서 만들고 싶다면: **Storage & Databases → Workers KV → Create a namespace** 에서 이름 `PHOTOS` 로 생성 → 네임스페이스의 ID를 복사해 위와 같이 붙여넣어도 됩니다.

### 3. Worker 배포

```bash
cd lucky-4cut-kiosk/worker
npm install        # (최초 1회, wrangler 설치)
npx wrangler deploy
```

배포가 끝나면 다음과 같은 주소가 출력됩니다:

```
https://lucky-4cut-worker.lucky4cut-yeoris.workers.dev
```

### 4. 키오스크(`index.html`)에 Worker 주소 연결

`lucky-4cut-kiosk/index.html`의 `<script>` 맨 위에 있는 상수에 배포된 주소를 넣습니다. (끝에 `/` 없이)

```js
const UPLOAD_API_BASE = "https://lucky-4cut-worker.lucky4cut-yeoris.workers.dev";
```

그다음 변경 사항을 GitHub Pages에 올리면 QR에 실제 다운로드 페이지가 연결됩니다.

> `UPLOAD_API_BASE`가 비어 있으면 업로드하지 않고, QR은 이벤트 페이지(`https://yeoris.github.io/Event/`)로 연결되며
> QR 패널에 **"연동 대기 중 · 서버 주소 미설정"** 배지가 표시됩니다.

## 배포 후 확인

```bash
# 1) 상태 확인
curl https://lucky-4cut-worker.lucky4cut-yeoris.workers.dev/health
# => {"ok":true,"storage":"kv","time":"..."}

# 2) JPEG 업로드 테스트 (키오스크는 720×2040 / 1020×1404 JPEG 90% 업로드)
curl -X POST "https://lucky-4cut-worker.lucky4cut-yeoris.workers.dev/api/upload" \
  -H "Content-Type: image/jpeg" \
  --data-binary @test.jpg
# => {"id":"...","url":"https://.../dl/<id>","imageUrl":"https://.../img/<id>.jpg","expiresAt":...}

# 3) 다운로드 페이지 / 사진 확인
curl -I "https://lucky-4cut-worker.lucky4cut-yeoris.workers.dev/dl/<id>"
curl -I "https://lucky-4cut-worker.lucky4cut-yeoris.workers.dev/img/<id>.jpg?download=1"
# => Content-Type: image/jpeg, Content-Disposition: attachment; filename="lucky-4cut.jpg"
```

## 로컬 개발

```bash
cd lucky-4cut-kiosk/worker
npx wrangler dev
# http://localhost:8787 에서 로컬 KV 시뮬레이션과 함께 실행됩니다.
```

`index.html`의 `UPLOAD_API_BASE`를 `http://localhost:8787`로 바꿔서 테스트해 볼 수도 있습니다.

## 설정 메모

- `wrangler.toml`
  - `PHOTOS` 바인딩 → Workers KV 네임스페이스 (2단계에서 받은 `id`를 꼭 넣어야 실제 배포됩니다)
  - `ALLOWED_ORIGIN` → 기본 `"*"`. 쉼표로 구분해 특정 출처만 허용할 수 있음 (예: `"https://yeoris.github.io"`)
  - `PUBLIC_BASE_URL` → 비워 두면 요청이 들어온 Worker 주소를 사용. 커스텀 도메인을 쓸 때 지정
- 업로드 API에는 별도 인증이 없습니다. 링크가 공개되지 않도록 키오스크 URL을 함부로 공유하지 마세요.
  (필요하면 Cloudflare Access·WAF 등으로 `/api/upload`를 보호할 수 있습니다.)
- **KV의 최종 일관성(eventual consistency)**: KV는 전 세계 엣지로 복제되며 보통 수 초~최대 60초 정도 걸립니다.
  키오스크와 같은 지역/통신망의 휴대폰은 거의 바로 보이고, 아주 드물게 업로드 직후 다른 지역에서 잠깐 안 보일 수 있어요.
  (그래도 사진은 12시간 동안 유지되니 잠시 후 다시 열면 됩니다.)
- KV TTL(12시간)이 지나면 키가 자동 삭제되므로, 뒤늦게 열린 링크는 "링크가 만료되었거나 삭제되었어요 (12시간 자동 삭제)" 페이지를 보여 줍니다.

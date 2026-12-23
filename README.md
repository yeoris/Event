# 럭키 인생네컷 키오스크 (실시간 카메라)

브라우저에서 바로 동작하는 4컷 사진 부스입니다. 별도 설치나 빌드 없이 `index.html` 파일 하나로 실행됩니다.

## 사용 방법

GitHub Pages 주소(`https://yeoris.github.io/Event/`)를 태블릿·휴대폰 브라우저에서 엽니다.
버튼을 누르면 브라우저가 카메라 권한을 요청하고, 허용하면 4컷 촬영을 진행합니다.
촬영이 끝나면 **실제 스캔되는 QR 코드**가 표시됩니다.

## 휴대폰 다운로드 QR (Cloudflare Worker + Workers KV, 신용카드 불필요)

`worker/` 폴더에 12시간 자동 삭제 백엔드가 들어 있습니다.

1. `worker/README.md` 순서대로 배포합니다. (Workers 무료 플랜 + KV 무료 한도, 결제수단 등록 없음)
   - `npx wrangler kv namespace create PHOTOS` → 나온 id를 `worker/wrangler.toml`에 붙여넣기
   - `npx wrangler deploy`
2. 배포된 Worker 주소를 `index.html`의 `<script>` 맨 위 상수에 넣습니다:

```js
const UPLOAD_API_BASE = "https://lucky-4cut-worker.<your-subdomain>.workers.dev";
```

### 동작 방식

- **`UPLOAD_API_BASE`가 설정된 경우**: 촬영한 4컷 PNG를 Worker(`POST /api/upload`)로 업로드 → KV(`PHOTOS`, 키 `img:{id}`, `expirationTtl: 43200` = 정확히 12시간)에 저장 → 받은 `/dl/{id}` 주소로 **실제 스캔 가능한 QR**을 그립니다.
  - 휴대폰으로 스캔하면 미리보기 + **사진 저장하기 (다운로드)** 버튼 + 남은 시간 카운트다운이 있는 페이지가 열립니다.
  - 사진과 링크는 **12시간 후 자동 삭제**됩니다. (KV TTL + Worker의 `expiresAt` 이중 검사)
  - 업로드 실패 시 **QR 다시 만들기** 버튼과 안내 문구가 뜨고, **기기 저장하기**는 그대로 동작합니다.
- **`UPLOAD_API_BASE`가 비어 있는 경우**: 업로드하지 않고, QR 패널에 **"연동 대기 중 · 서버 주소 미설정"** 배지를 표시합니다. QR은 가짜 주소 대신 실제 열리는 이벤트 페이지(`https://yeoris.github.io/Event/`)로 연결되고, `기기 저장하기`로 바로 저장할 수 있습니다.

### QR 코드

- [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) v1.4.4 (MIT)를 `index.html`에 **내장**해서 CDN·인터넷 없이도 실제 스캔되는 QR을 만듭니다. (여백 4모듈 quiet zone, 고해상도 캔버스)
- 내장 라이브러리가 실패하는 예외 상황에만 `api.qrserver.com` QR 이미지로 대체합니다.

## 안내

- 실시간 카메라는 `getUserMedia` API를 사용하므로 HTTPS 환경에서만 동작합니다.
- `UPLOAD_API_BASE`가 비어 있으면 사진은 브라우저 안에서만 처리되며 어디에도 업로드되지 않습니다.
- `UPLOAD_API_BASE`를 설정하면 촬영한 4컷 PNG만 Worker의 KV로 업로드되며, 12시간 뒤 자동으로 삭제됩니다.

# CLAUDE.md — 럭키 키오스크 스튜디오 (yeoris/Event) 공동 작업실 규칙

이 파일은 Claude Code가 이 저장소를 열 때 자동으로 읽는 공동 작업 안내서예요.
유정님 · Claude · 피노가 같은 기준 위에서 일하도록, 작업 전에 이 파일과 `docs/SPEC.md`, `docs/HANDOFF.md`를 먼저 확인해 주세요.

## 프로젝트 개요

- **프로젝트**: 럭키 키오스크 스튜디오 (Lucky Kiosk Studio / Event 4-cut live camera web app)
- **저장소**: `yeoris/Event` (public) — `main` 브랜치 루트가 그대로 라이브
- **현재 구현**: 4컷 실시간 카메라 포토부스 + 12시간 자동 삭제 QR 다운로드
- **예정 모드**: 슬롯머신, 제품뽑기(인형뽑기), 요금제·브랜딩 확장 — 자세한 내용은 [`docs/SPEC.md`](docs/SPEC.md)

## 라이브 주소 (공개 정보)

| 구분 | 주소 | 비고 |
| --- | --- | --- |
| 프론트엔드 (GitHub Pages) | https://yeoris.github.io/Event/ | `index.html` (main 루트, 빌드 없음) |
| 백엔드 (Cloudflare Worker) | https://lucky-4cut-worker.lucky4cut-yeoris.workers.dev | `worker/` |
| 상태 확인 | `GET /health` | `{ "ok": true, "storage": "kv", "time": ... }` |
| 사진 업로드 | `POST /api/upload` | PNG/JPEG, 최대 10MB → `{ id, url, imageUrl, expiresAt }` |
| 다운로드 페이지 | `GET /dl/:id` | 사진 미리보기 + 저장 버튼 + 남은 시간 안내 (한국어 모바일 페이지) |
| 사진 파일 | `GET /img/:id.jpg` | `?download=1` → `attachment; filename="lucky-4cut.jpg"` |

- **저장소**: Cloudflare Workers KV 네임스페이스 `PHOTOS` (바인딩 `PHOTOS`, 키 `img:{id}`)
  - `expirationTtl: 43200` (정확히 12시간) + Worker의 `metadata.expiresAt` 이중 검사 → 만료·삭제 시 `410 Gone`
  - **R2 사용 안 함 · 신용카드 등록 없는 무료 구성** (Workers Free 플랜 + KV 무료 한도)
  - KV 네임스페이스 ID·CORS(`ALLOWED_ORIGIN`)·`PUBLIC_BASE_URL` 등 설정값은 `worker/wrangler.toml` 참고

## 공동 작업실 동기화 규칙 (매 세션 지킬 것)

1. **세션 시작**: `git pull` → `docs/SPEC.md` → `docs/HANDOFF.md` 순서로 읽는다. 최근 변경은 `docs/CHANGELOG.md`로 훑는다.
2. **의미 있는 변경 후에는 같은 커밋에서**:
   - `docs/HANDOFF.md`의 상태 표 · 할 일 · 다음 담당을 최신으로 갱신한다.
   - `docs/CHANGELOG.md` 맨 위에 날짜가 붙은 한 줄을 추가한다.
   - 기획·동작이 바뀌었으면 `docs/SPEC.md`도 맞춘다.
3. **큰 기능 변경은 브랜치 + PR**로 올린다. PR 본문은 `.github/ISSUE_TEMPLATE/handoff.md` 형식(담당 · 관련 파일 · 완료 기준 · 참고 자료)에 맞춰 적는다.
4. **인수인계 메모**:
   - **피노에게**: 배포(Cloudflare `wrangler deploy`, GitHub Pages), Cloudflare/KV 설정, E2E 검증, 문서 동기화가 필요할 때 → PR 본문이나 `docs/HANDOFF.md`에 남긴다.
   - **유정님에게**: 디자인·기획·비즈니스 결정(요금제 가격, 프레임 디자인, 모드 우선순위 등)이 필요할 때 → `docs/HANDOFF.md`의 `## 유정님 확인 대기`에 질문을 적는다.
5. **비밀값 금지**: API 토큰, `.env`, `.dev.vars`, 비밀번호, 인증 키를 커밋하지 않는다. Cloudflare API 토큰은 피노가 vault에서만 사용하며 저장소·문서·로그에 값을 남기지 않는다. (`worker/.gitignore`에 `node_modules/`, `.wrangler/`, `dist/`, `.dev.vars`가 포함되어 있음)

## 작업 범위와 주의사항

- **라이브 흐름 보호**: `블러 뷰파인더 → 세로형/가로형 선택 → 3/5/7초 타이머 → 4컷 자동 촬영·즉시 반영 → 3× HD JPEG 90% → 실제 QR → /dl/:id 다운로드 → 90초 자동 리셋` 흐름이 깨지지 않아야 한다.
- **API 계약 유지**: Worker 응답(`id`, `url`, `imageUrl`, `expiresAt`)과 경로(`/api/upload`, `/dl/:id`, `/img/:id.jpg`, `/health`)를 바꾸면 `index.html` · `worker/` · `README.md` · `docs/SPEC.md`를 함께 고친다.
- **배포는 피노 담당**: Cloudflare 배포(`wrangler deploy`)와 GitHub Pages 설정은 Claude가 직접 하지 않고 피노에게 넘긴다.
- **계정·비밀값**: Cloudflare 계정·토큰, 커스텀 도메인 등 외부 계정 작업도 피노가 맡는다.
- **문서 언어**: 한국어. 기술 식별자 · 명령 · URL은 원문 그대로.

## 저장소 구조

```
/
├─ index.html                     # 4컷 키오스크 프론트엔드 (단일 파일, 빌드 없음) → GitHub Pages
├─ README.md                      # 사용·배포 요약
├─ CLAUDE.md                      # (이 파일) Claude Code용 공동 작업실 규칙
├─ docs/
│  ├─ SPEC.md                     # 통합 제품 스펙 (기획·요금제·기능 사양·아키텍처)
│  ├─ HANDOFF.md                  # 역할 분담·상태·할 일·인수인계 템플릿
│  └─ CHANGELOG.md                # 날짜별 검증된 마일스톤 (최신이 위)
├─ .github/ISSUE_TEMPLATE/
│  └─ handoff.md                  # 작업 요청/인수인계 이슈 템플릿
└─ worker/
   ├─ src/index.js                # Cloudflare Worker (업로드·KV·다운로드 페이지·이미지·헬스)
   ├─ wrangler.toml               # Worker 이름·KV 바인딩·환경 변수
   ├─ package.json                # wrangler v4 스크립트 (dev / deploy / dry-run / tail)
   ├─ .gitignore
   └─ README.md                   # 백엔드 API·무료 한도·배포 순서
```

## 로컬 확인·검증 명령어

```bash
# 1) JS 문법 확인
node --check worker/src/index.js
# index.html 안의 <script> 블록은 추출해서 node --check

# 2) Worker 로컬 실행 (KV 시뮬레이션)
cd worker && npm install && npx wrangler dev   # http://localhost:8787

# 3) 라이브 상태 확인
curl https://lucky-4cut-worker.lucky4cut-yeoris.workers.dev/health
curl -I https://yeoris.github.io/Event/
```

- 실시간 카메라(`getUserMedia`)는 **HTTPS 또는 localhost**에서만 열린다. (Pages 주소는 HTTPS)
- `index.html` 맨 위 `UPLOAD_API_BASE`가 비어 있으면 업로드 없이 "연동 대기 중 · 서버 주소 미설정" 배지와 이벤트 페이지 QR로 동작한다.

## 관련 문서

- 제품 스펙: [`docs/SPEC.md`](docs/SPEC.md)
- 현재 상태·할 일: [`docs/HANDOFF.md`](docs/HANDOFF.md)
- 변경 이력: [`docs/CHANGELOG.md`](docs/CHANGELOG.md)

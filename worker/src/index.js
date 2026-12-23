/**
 * LUCKY 4-CUT ♥ — Cloudflare Worker + Workers KV 백엔드 (신용카드 등록 불필요)
 *
 * - POST /api/upload   사진(PNG/JPEG, 최대 10MB)을 KV 네임스페이스(PHOTOS)에 저장하고
 *                      다운로드 페이지 주소 `/dl/:id` 와 12시간 만료 시각을 돌려줍니다.
 * - GET  /img/:id.png 또는 /img/:id.jpg  저장된 실제 사진 (저장된 매직 바이트에 맞는 Content-Type 으로 응답,
 *                      만료됐으면 삭제 후 410 Gone). ?download=1 이면 attachment 로 내려받기
 * - GET  /dl/:id       12시간 자동 삭제 안내 + 사진 미리보기 + 다운로드 버튼이 있는 한국어 모바일 페이지
 * - GET  /health       { ok: true }
 *
 * 저장: KV 키 `img:{id}` (12자리 난수 base62), `expirationTtl: 43200` (정확히 12시간) ->
 *       KV 가 자동 삭제하며, Worker 도 응답 전에 metadata.expiresAt 을 한 번 더 확인합니다.
 */

const PHOTO_TTL_SECONDS = 12 * 60 * 60; // 43200초 = 정확히 12시간
const PHOTO_TTL_MS = PHOTO_TTL_SECONDS * 1000; // 12시간
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10MB (KV 값 최대 25MiB 이내)
const KEY_PREFIX = 'img:';
const ID_PATTERN = /^[A-Za-z0-9]{8,32}$/;
const ID_LENGTH = 12;
const ID_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const DEFAULT_ALLOWED_ORIGINS = ['https://yeoris.github.io'];

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const method = request.method.toUpperCase();
    const corsOrigin = resolveCorsOrigin(request, env);
    const corsHeaders = buildCorsHeaders(corsOrigin);
    const headOnly = method === 'HEAD';

    // CORS 프리플라이트
    if (method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    try {
      const path = normalizePath(url.pathname);

      if (path === '/health' && (method === 'GET' || headOnly)) {
        return jsonResponse(
          { ok: true, storage: 'kv', time: new Date().toISOString() },
          200,
          corsHeaders,
          headOnly
        );
      }

      if (path === '/' && (method === 'GET' || headOnly)) {
        return jsonResponse(
          {
            ok: true,
            name: 'lucky-4cut-worker',
            storage: 'Cloudflare Workers KV (PHOTOS)',
            ttlHours: PHOTO_TTL_MS / 3600000,
            maxUploadMB: MAX_UPLOAD_BYTES / (1024 * 1024),
            endpoints: {
              upload: 'POST /api/upload',
              image: 'GET /img/:id.(png|jpg)?download=1',
              downloadPage: 'GET /dl/:id',
              health: 'GET /health',
            },
          },
          200,
          corsHeaders,
          headOnly
        );
      }

      if (path === '/api/upload') {
        if (method !== 'POST') {
          return methodNotAllowed('POST, OPTIONS', corsHeaders, headOnly);
        }
        return await handleUpload(request, env, url, corsHeaders);
      }

      let match = path.match(/^\/img\/([^/]+)$/);
      if (match) {
        if (method !== 'GET' && !headOnly) {
          return methodNotAllowed('GET, HEAD, OPTIONS', corsHeaders, headOnly);
        }
        const id = match[1].replace(/\.(?:png|jpe?g)$/i, '');
        return await handleImage(request, env, id, url, corsHeaders, headOnly);
      }

      match = path.match(/^\/dl\/([^/]+)$/);
      if (match) {
        if (method !== 'GET' && !headOnly) {
          return methodNotAllowed('GET, HEAD, OPTIONS', corsHeaders, false);
        }
        return await handleDownloadPage(env, match[1], corsHeaders, headOnly);
      }

      return jsonResponse(
        { error: 'not_found', message: '요청하신 경로를 찾을 수 없어요.' },
        404,
        corsHeaders,
        headOnly
      );
    } catch (err) {
      console.error('Unhandled error:', (err && err.stack) || err);
      return jsonResponse(
        { error: 'server_error', message: '일시적인 서버 오류가 발생했어요. 잠시 후 다시 시도해 주세요.' },
        500,
        corsHeaders,
        headOnly
      );
    }
  },
};

/* ------------------------------------------------------------------ */
/* CORS                                                                */
/* ------------------------------------------------------------------ */

function resolveCorsOrigin(request, env) {
  const configuredRaw = env && env.ALLOWED_ORIGIN != null ? String(env.ALLOWED_ORIGIN).trim() : '*';

  // 기본값(*) 또는 빈 값이면 모든 출처 허용
  if (!configuredRaw || configuredRaw === '*') return '*';

  const configured = configuredRaw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (configured.includes('*')) return '*';

  const allowed = new Set(DEFAULT_ALLOWED_ORIGINS);
  for (const origin of configured) allowed.add(origin);

  const origin = request.headers.get('Origin') || '';
  if (!origin) {
    // 브라우저가 아닌 클라이언트(curl 등)에는 첫 번째 설정 출처를 그대로 안내
    return configured[0] || DEFAULT_ALLOWED_ORIGINS[0];
  }
  if (allowed.has(origin)) return origin;
  if (/^http:\/\/localhost(:\d+)?$/i.test(origin)) return origin;
  if (/^http:\/\/127\.0\.0\.1(:\d+)?$/i.test(origin)) return origin;
  if (/^https:\/\/localhost(:\d+)?$/i.test(origin)) return origin;
  if (/^https:\/\/([a-z0-9-]+\.)?yeoris\.github\.io$/i.test(origin)) return origin;

  // 허용되지 않은 출처: Access-Control-Allow-Origin 헤더를 붙이지 않음
  return '';
}

function buildCorsHeaders(corsOrigin) {
  const headers = new Headers();
  if (corsOrigin) {
    headers.set('Access-Control-Allow-Origin', corsOrigin);
    if (corsOrigin !== '*') headers.set('Vary', 'Origin');
  }
  headers.set('Access-Control-Allow-Methods', 'GET, HEAD, POST, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Content-Type');
  headers.set('Access-Control-Max-Age', '86400');
  headers.set('Access-Control-Expose-Headers', 'Content-Disposition, Content-Length, Content-Type');
  return headers;
}

/* ------------------------------------------------------------------ */
/* 공통 응답/유틸                                                       */
/* ------------------------------------------------------------------ */

function normalizePath(pathname) {
  if (!pathname) return '/';
  const trimmed = pathname.replace(/\/+$/, '');
  return trimmed === '' ? '/' : trimmed;
}

function jsonResponse(data, status, corsHeaders, headOnly) {
  const headers = new Headers(corsHeaders);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  return new Response(headOnly ? null : JSON.stringify(data), { status, headers });
}

function htmlResponse(html, status, corsHeaders, headOnly, extraHeaders) {
  const headers = new Headers(corsHeaders);
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set(
    'Content-Security-Policy',
    "default-src 'self'; img-src 'self' data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
  );
  if (extraHeaders) {
    for (const [key, value] of Object.entries(extraHeaders)) headers.set(key, value);
  }
  return new Response(headOnly ? null : html, { status, headers });
}

function textResponse(text, status, corsHeaders, headOnly) {
  const headers = new Headers(corsHeaders);
  headers.set('Content-Type', 'text/plain; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  return new Response(headOnly ? null : text, { status, headers });
}

function methodNotAllowed(allow, corsHeaders, headOnly) {
  const headers = new Headers(corsHeaders);
  headers.set('Allow', allow);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  headers.set('Cache-Control', 'no-store');
  headers.set('X-Content-Type-Options', 'nosniff');
  return new Response(
    headOnly ? null : JSON.stringify({ error: 'method_not_allowed', message: '지원하지 않는 요청 방식이에요.' }),
    { status: 405, headers }
  );
}

function keyForId(id) {
  return KEY_PREFIX + id;
}

function generateId(length) {
  const out = [];
  const buf = new Uint8Array(length * 2);
  const max = 256 - (256 % ID_ALPHABET.length); // 248: modulo bias 없는 rejection sampling
  while (out.length < length) {
    crypto.getRandomValues(buf);
    for (let i = 0; i < buf.length && out.length < length; i++) {
      if (buf[i] < max) out.push(ID_ALPHABET[buf[i] % ID_ALPHABET.length]);
    }
  }
  return out.join('');
}

function publicBase(request, env) {
  const configured = env && env.PUBLIC_BASE_URL ? String(env.PUBLIC_BASE_URL).trim() : '';
  const base = configured || new URL(request.url).origin;
  return base.replace(/\/+$/, '');
}

function detectImageType(bytes) {
  if (!bytes || bytes.length < 8) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }
  // JPEG: FF D8 FF
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }
  return null;
}

function extensionFor(contentType) {
  return contentType === 'image/jpeg' ? 'jpg' : 'png';
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** epoch ms → "2026년 12월 24일 (목) 오전 10:13" (한국 시간 KST 기준) */
function formatKstDateTime(ms) {
  const kst = new Date(Number(ms) + 9 * 60 * 60 * 1000);
  const days = ['일', '월', '화', '수', '목', '금', '토'];
  const year = kst.getUTCFullYear();
  const month = kst.getUTCMonth() + 1;
  const date = kst.getUTCDate();
  const day = days[kst.getUTCDay()];
  const hours24 = kst.getUTCHours();
  const minutes = kst.getUTCMinutes();
  const ampm = hours24 < 12 ? '오전' : '오후';
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  const mm = String(minutes).padStart(2, '0');
  return `${year}년 ${month}월 ${date}일 (${day}) ${ampm} ${hours12}:${mm}`;
}

/* ------------------------------------------------------------------ */
/* POST /api/upload                                                    */
/* ------------------------------------------------------------------ */

async function handleUpload(request, env, url, corsHeaders) {
  if (!env || !env.PHOTOS) {
    return jsonResponse(
      { error: 'server_error', message: 'KV 네임스페이스 바인딩(PHOTOS)이 설정되지 않았어요.' },
      500,
      corsHeaders,
      false
    );
  }

  const contentType = (request.headers.get('Content-Type') || '').toLowerCase();

  // Content-Length 로 1차 용량 제한 (본문을 읽기 전에 차단)
  const declaredLength = Number(request.headers.get('Content-Length') || 0);
  if (Number.isFinite(declaredLength) && declaredLength > contentLengthLimit(contentType)) {
    return payloadTooLarge(corsHeaders);
  }

  let bytes = null;

  try {
    if (contentType.startsWith('multipart/form-data')) {
      const form = await request.formData();
      let file = form.get('image');

      // 'image' 필드가 없으면 파일 성격의 첫 번째 값(File/Blob)을 사용
      if (!file || typeof file.arrayBuffer !== 'function') {
        for (const value of form.values()) {
          if (value && typeof value === 'object' && typeof value.arrayBuffer === 'function') {
            file = value;
            break;
          }
        }
      }
      if (!file || typeof file.arrayBuffer !== 'function') {
        return jsonResponse(
          {
            error: 'bad_request',
            message: 'multipart/form-data 의 image 필드에 PNG 또는 JPEG 파일을 넣어 주세요.',
          },
          400,
          corsHeaders,
          false
        );
      }
      if (typeof file.size === 'number' && file.size > MAX_UPLOAD_BYTES) {
        return payloadTooLarge(corsHeaders);
      }
      bytes = new Uint8Array(await file.arrayBuffer());
    } else if (contentType.startsWith('application/json')) {
      let body;
      try {
        body = await request.json();
      } catch (_) {
        return jsonResponse(
          { error: 'bad_request', message: 'JSON 본문을 해석할 수 없어요.' },
          400,
          corsHeaders,
          false
        );
      }
      const dataUrl =
        body && typeof body === 'object'
          ? body.dataUrl || body.data_url || body.image || body.data
          : null;
      const parsed = parseDataUrl(dataUrl);
      if (!parsed) {
        return jsonResponse(
          {
            error: 'bad_request',
            message:
              'dataUrl 필드에 "data:image/png;base64,..." 형태의 PNG 또는 JPEG 데이터를 넣어 주세요.',
          },
          400,
          corsHeaders,
          false
        );
      }
      bytes = parsed.bytes;
    } else {
      // 원본 바이너리 (Content-Type: image/png, image/jpeg 등)
      bytes = await readBodyWithLimit(request, MAX_UPLOAD_BYTES);
    }
  } catch (err) {
    if (err && err.code === 'TOO_LARGE') {
      return payloadTooLarge(corsHeaders);
    }
    console.error('Upload read error:', (err && err.stack) || err);
    return jsonResponse(
      { error: 'bad_request', message: '업로드 본문을 읽지 못했어요.' },
      400,
      corsHeaders,
      false
    );
  }

  if (!bytes || bytes.byteLength === 0) {
    return jsonResponse(
      { error: 'bad_request', message: '빈 파일은 업로드할 수 없어요.' },
      400,
      corsHeaders,
      false
    );
  }
  if (bytes.byteLength > MAX_UPLOAD_BYTES) {
    return payloadTooLarge(corsHeaders);
  }

  // 실제 파일 시그니처(매직 바이트)로 PNG/JPEG 인지 검증
  const mime = detectImageType(bytes);
  if (!mime) {
    return jsonResponse(
      { error: 'unsupported_media_type', message: 'PNG 또는 JPEG 이미지만 업로드할 수 있어요.' },
      415,
      corsHeaders,
      false
    );
  }

  const id = generateId(ID_LENGTH);
  const key = keyForId(id);
  const now = Date.now();
  const expiresAt = now + PHOTO_TTL_MS;

  // Uint8Array 를 정확한 길이의 ArrayBuffer 로 복사해서 KV 에 저장
  const arrayBuffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);

  try {
    await env.PHOTOS.put(key, arrayBuffer, {
      // 43200초 = 12시간. KV 가 만료 시점에 자동으로 삭제합니다.
      expirationTtl: PHOTO_TTL_SECONDS,
      metadata: {
        expiresAt,
        contentType: mime,
        uploadedAt: now,
        size: bytes.byteLength,
      },
    });
  } catch (err) {
    console.error('KV put error:', (err && err.stack) || err);
    return jsonResponse(
      { error: 'server_error', message: '사진을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.' },
      500,
      corsHeaders,
      false
    );
  }

  const base = publicBase(request, env);
  const responseBody = {
    id,
    url: `${base}/dl/${id}`,
    imageUrl: `${base}/img/${id}.${extensionFor(mime)}`,
    expiresAt,
    expiresAtIso: new Date(expiresAt).toISOString(),
  };

  return jsonResponse(responseBody, 201, corsHeaders, false);
}

function contentLengthLimit(contentType) {
  if (contentType.startsWith('application/json')) {
    // base64 는 원본보다 약 1.33배 커짐
    return Math.ceil(MAX_UPLOAD_BYTES * 1.4) + 64 * 1024;
  }
  if (contentType.startsWith('multipart/form-data')) {
    return MAX_UPLOAD_BYTES + 256 * 1024;
  }
  return MAX_UPLOAD_BYTES;
}

function payloadTooLarge(corsHeaders) {
  return jsonResponse(
    { error: 'payload_too_large', message: '사진은 최대 10MB까지 업로드할 수 있어요.' },
    413,
    corsHeaders,
    false
  );
}

function parseDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string') return null;
  const match = /^data:(image\/(?:png|jpeg|jpg));base64,([\s\S]+)$/i.exec(dataUrl.trim());
  if (!match) return null;
  let binary;
  try {
    binary = atob(match[2].replace(/\s+/g, ''));
  } catch (_) {
    return null;
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return { bytes, mime: match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase() };
}

async function readBodyWithLimit(request, limit) {
  if (!request.body) {
    const buf = await request.arrayBuffer();
    if (buf.byteLength > limit) {
      const err = new Error('payload too large');
      err.code = 'TOO_LARGE';
      throw err;
    }
    return new Uint8Array(buf);
  }

  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        try {
          await reader.cancel();
        } catch (_) {}
        const err = new Error('payload too large');
        err.code = 'TOO_LARGE';
        throw err;
      }
      chunks.push(value);
    }
  } finally {
    try {
      reader.releaseLock();
    } catch (_) {}
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* KV 에서 사진 꺼내기 (만료 검사 포함)                                  */
/* ------------------------------------------------------------------ */

/**
 * KV 에서 `img:{id}` 를 읽어 { status: 'ok', bytes, metadata } 또는
 * { status: 'gone' } / { status: 'error' } 를 돌려줍니다.
 * metadata.expiresAt 이 지났으면 KV 키를 삭제합니다.
 */
async function loadPhoto(env, id) {
  const key = keyForId(id);
  let result;
  try {
    result = await env.PHOTOS.getWithMetadata(key, { type: 'arrayBuffer' });
  } catch (err) {
    console.error('KV get error:', (err && err.stack) || err);
    return { status: 'error' };
  }

  const value = result && result.value;
  const metadata = (result && result.metadata) || null;

  if (!value) {
    // KV TTL(12시간)로 자동 삭제됐거나 존재하지 않는 id
    return { status: 'gone' };
  }

  const expiresAt = Number(metadata && metadata.expiresAt) || 0;
  if (!expiresAt || Date.now() >= expiresAt) {
    try {
      await env.PHOTOS.delete(key);
    } catch (err) {
      console.error('KV delete (expired) error:', (err && err.stack) || err);
    }
    return { status: 'gone' };
  }

  return { status: 'ok', bytes: value, metadata: metadata || {}, expiresAt };
}

/* ------------------------------------------------------------------ */
/* GET /img/:id.png                                                    */
/* ------------------------------------------------------------------ */

async function handleImage(request, env, id, url, corsHeaders, headOnly) {
  if (!ID_PATTERN.test(id)) {
    return textResponse('사진을 찾을 수 없어요.', 410, corsHeaders, headOnly);
  }
  if (!env || !env.PHOTOS) {
    return textResponse('서버 설정 오류로 사진을 불러오지 못했어요.', 500, corsHeaders, headOnly);
  }

  const photo = await loadPhoto(env, id);
  if (photo.status === 'error') {
    return textResponse('사진을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.', 500, corsHeaders, headOnly);
  }
  if (photo.status === 'gone') {
    return textResponse(
      '사진이 만료되었거나 삭제되었어요. (12시간 자동 삭제)',
      410,
      corsHeaders,
      headOnly
    );
  }

  const contentType = photo.metadata.contentType || 'image/png';
  const ext = extensionFor(contentType);
  const wantsDownload = url.searchParams.get('download') === '1';
  const filename = wantsDownload ? `lucky-4cut.${ext}` : `lucky-4cut-${id}.${ext}`;
  // 만료가 1시간 미만으로 남으면 그만큼만 캐시 (만료된 사진이 캐시로 남지 않도록)
  const remainingSeconds = Math.floor((photo.expiresAt - Date.now()) / 1000);
  const maxAge = Math.max(0, Math.min(3600, remainingSeconds));

  const headers = new Headers(corsHeaders);
  headers.set('Content-Type', contentType);
  headers.set('Content-Disposition', `${wantsDownload ? 'attachment' : 'inline'}; filename="${filename}"`);
  headers.set('Cache-Control', `public, max-age=${maxAge}`);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Accept-Ranges', 'none');

  return new Response(headOnly ? null : photo.bytes, { status: 200, headers });
}

/* ------------------------------------------------------------------ */
/* GET /dl/:id                                                         */
/* ------------------------------------------------------------------ */

async function handleDownloadPage(env, rawId, corsHeaders, headOnly) {
  const id = String(rawId || '').replace(/\.html?$/i, '');

  if (!ID_PATTERN.test(id)) {
    return htmlResponse(renderExpiredPage(), 410, corsHeaders, headOnly);
  }
  if (!env || !env.PHOTOS) {
    return htmlResponse(
      renderExpiredPage('서버 설정에 문제가 있어 사진을 불러오지 못했어요.'),
      500,
      corsHeaders,
      headOnly
    );
  }

  const photo = await loadPhoto(env, id);
  if (photo.status === 'error') {
    return htmlResponse(
      renderExpiredPage('사진 정보를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.'),
      500,
      corsHeaders,
      headOnly
    );
  }
  if (photo.status === 'gone') {
    return htmlResponse(renderExpiredPage(), 410, corsHeaders, headOnly);
  }

  const page = renderDownloadPage({
    id,
    expiresAt: photo.expiresAt,
    contentType: photo.metadata.contentType || 'image/png',
  });
  return htmlResponse(page, 200, corsHeaders, headOnly, {
    'X-Robots-Tag': 'noindex, nofollow, noarchive',
  });
}

function renderDownloadPage({ id, expiresAt, contentType }) {
  const safeId = encodeURIComponent(id);
  const expiresText = escapeHtml(formatKstDateTime(expiresAt));
  const ext = extensionFor(contentType === 'image/jpeg' ? 'image/jpeg' : 'image/png');
  const imgSrc = `/img/${safeId}.${ext}`;
  const downloadHref = `/img/${safeId}.${ext}?download=1`;

  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
<meta name="robots" content="noindex,nofollow,noarchive" />
<meta name="theme-color" content="#D92B24" />
<title>LUCKY 4-CUT ♥ 사진 다운로드</title>
<style>
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  html, body {
    margin: 0; padding: 0; min-height: 100%;
    font-family: -apple-system, BlinkMacSystemFont, 'Pretendard', 'Noto Sans KR', sans-serif;
    background: linear-gradient(175deg, #D92B24 0%, #9E1410 100%);
    color: #1A0E11;
  }
  body {
    min-height: 100vh; min-height: 100dvh;
    padding: 26px 16px 40px;
    display: flex; flex-direction: column; align-items: center; justify-content: flex-start;
  }
  .card {
    width: 100%; max-width: 430px;
    background: #FFF9F7;
    border-radius: 24px;
    padding: 24px 20px 26px;
    box-shadow: 0 18px 44px rgba(48, 6, 6, 0.45);
    display: flex; flex-direction: column; align-items: center; text-align: center;
  }
  .logo {
    margin: 0;
    font-size: 28px; font-weight: 900; letter-spacing: 0.03em; line-height: 1.15;
    color: #D92B24;
    text-shadow: -1.5px -1.5px 0 #1A0B0B, 1.5px -1.5px 0 #1A0B0B, -1.5px 1.5px 0 #1A0B0B, 1.5px 1.5px 0 #1A0B0B, 0 3px 0 #1A0B0B;
    transform: rotate(-1.5deg);
  }
  .heart { color: #FF6B62; }
  .subtitle { margin: 10px 0 16px; font-size: 14px; font-weight: 700; color: #6B4A4C; }
  .preview {
    width: 100%;
    background: #FFFFFF;
    border: 2px solid #F1D6D3;
    border-radius: 16px;
    padding: 10px;
    display: flex; align-items: center; justify-content: center;
    box-shadow: inset 0 1px 0 #FFFFFF, 0 8px 18px rgba(173, 24, 19, 0.12);
  }
  .preview img {
    display: block;
    max-width: 100%;
    max-height: 62vh;
    max-height: 62dvh;
    width: auto; height: auto;
    border-radius: 8px;
    object-fit: contain;
  }
  .save-btn {
    margin-top: 18px;
    width: 100%;
    min-height: 58px;
    padding: 14px 18px;
    border-radius: 16px;
    background: #D92B24;
    color: #FFFFFF;
    font-size: 18px; font-weight: 900; letter-spacing: 0.01em;
    text-decoration: none;
    display: flex; align-items: center; justify-content: center; gap: 8px;
    box-shadow: 0 10px 22px rgba(173, 24, 19, 0.38);
    transition: transform 0.12s ease, background 0.12s ease;
  }
  .save-btn:active { transform: scale(0.98); background: #B81E18; }
  .tip {
    margin: 12px 0 0;
    font-size: 12.5px; line-height: 1.5; font-weight: 600;
    color: #6B4A4C;
  }
  .timer {
    margin-top: 16px;
    width: 100%;
    padding: 13px 14px;
    border-radius: 14px;
    background: #FFECE9;
    border: 1.5px dashed #E59C97;
    display: flex; flex-direction: column; gap: 4px;
  }
  .timer-title { font-size: 13px; font-weight: 800; color: #AD1813; }
  .timer-count {
    font-size: 20px; font-weight: 900; color: #1A0E11;
    font-variant-numeric: tabular-nums;
  }
  .timer-until { font-size: 11.5px; font-weight: 600; color: #8A5F61; }
  .footnote {
    margin: 14px 0 0;
    font-size: 12px; line-height: 1.55; color: #8A5F61;
  }
  .expired-box {
    padding: 26px 8px 8px;
    display: flex; flex-direction: column; align-items: center; gap: 6px;
  }
  .expired-icon { font-size: 52px; line-height: 1; }
  .expired-box h2 { margin: 10px 0 0; font-size: 20px; font-weight: 900; color: #1A0E11; }
  .expired-box p { margin: 0; font-size: 14px; font-weight: 700; color: #AD1813; }
  .expired-box .expired-sub { font-weight: 600; color: #6B4A4C; margin-top: 6px; }
  .hidden { display: none !important; }
  @media (max-width: 360px) {
    .card { padding: 20px 14px 22px; }
    .logo { font-size: 24px; }
    .save-btn { font-size: 16px; }
  }
</style>
</head>
<body>
  <main class="card">
    <h1 class="logo">LUCKY 4-CUT <span class="heart">♥</span></h1>
    <p class="subtitle">인생네컷이 완성됐어요!</p>

    <div class="preview" id="preview">
      <img id="photo" src="${imgSrc}" alt="LUCKY 4-CUT 사진 미리보기" />
    </div>

    <a class="save-btn" id="save-btn" href="${downloadHref}" download="lucky-4cut.${ext}">사진 저장하기 (다운로드)</a>

    <p class="tip" id="tip">📱 아이폰·안드로이드 모두 사진을 길게 눌러 '사진 앱에 저장'도 가능해요!</p>

    <section class="timer" id="timer" aria-label="자동 삭제까지 남은 시간">
      <div class="timer-title">⏳ 12시간 후 자동 삭제</div>
      <div class="timer-count" id="countdown">남은 시간 계산 중...</div>
      <div class="timer-until">${expiresText} 까지</div>
    </section>

    <p class="footnote" id="footnote">이 링크와 사진은 업로드 후 <strong>12시간이 지나면 자동으로 삭제</strong>돼요.<br />지금 저장해 주세요!</p>

    <div class="expired-box hidden" id="expired-box">
      <div class="expired-icon">⏰</div>
      <h2>링크가 만료되었거나 삭제되었어요</h2>
      <p>(12시간 자동 삭제)</p>
      <p class="expired-sub">사진은 새로 촬영해서 다시 받아 주세요.</p>
    </div>
  </main>

  <script>
    (function () {
      var expiresAt = ${Number(expiresAt)};
      var countdownEl = document.getElementById('countdown');
      var timerEl = document.getElementById('timer');
      var previewEl = document.getElementById('preview');
      var saveEl = document.getElementById('save-btn');
      var tipEl = document.getElementById('tip');
      var footnoteEl = document.getElementById('footnote');
      var expiredEl = document.getElementById('expired-box');
      var finished = false;
      var timeoutId = null;

      function pad2(n) { return n < 10 ? '0' + n : String(n); }

      function showExpired() {
        if (finished) return;
        finished = true;
        if (timeoutId) { clearTimeout(timeoutId); timeoutId = null; }
        if (previewEl) previewEl.classList.add('hidden');
        if (saveEl) saveEl.classList.add('hidden');
        if (tipEl) tipEl.classList.add('hidden');
        if (timerEl) timerEl.classList.add('hidden');
        if (footnoteEl) footnoteEl.classList.add('hidden');
        if (expiredEl) expiredEl.classList.remove('hidden');
      }

      function tick() {
        if (finished) return;
        var left = expiresAt - Date.now();
        if (left <= 0) { showExpired(); return; }
        var totalSec = Math.ceil(left / 1000);
        var h = Math.floor(totalSec / 3600);
        var m = Math.floor((totalSec % 3600) / 60);
        var s = totalSec % 60;
        countdownEl.textContent = pad2(h) + '시간 ' + pad2(m) + '분 ' + pad2(s) + '초 남음';
        timeoutId = setTimeout(tick, 500);
      }

      if (!isFinite(expiresAt) || expiresAt <= Date.now()) {
        showExpired();
      } else {
        tick();
      }
    })();
  </script>
</body>
</html>`;
}

function renderExpiredPage(extraMessage) {
  const extra = extraMessage ? `<p class="note">${escapeHtml(extraMessage)}</p>` : '';
  return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
<meta name="robots" content="noindex,nofollow,noarchive" />
<meta name="theme-color" content="#D92B24" />
<title>링크 만료 · LUCKY 4-CUT ♥</title>
<style>
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  html, body {
    margin: 0; padding: 0; min-height: 100%;
    font-family: -apple-system, BlinkMacSystemFont, 'Pretendard', 'Noto Sans KR', sans-serif;
    background: linear-gradient(175deg, #D92B24 0%, #9E1410 100%);
    color: #1A0E11;
  }
  body {
    min-height: 100vh; min-height: 100dvh;
    padding: 30px 16px 40px;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
  }
  .card {
    width: 100%; max-width: 390px;
    background: #FFF9F7;
    border-radius: 24px;
    padding: 34px 22px 32px;
    text-align: center;
    box-shadow: 0 18px 44px rgba(48, 6, 6, 0.45);
  }
  .logo {
    margin: 0 0 18px;
    font-size: 24px; font-weight: 900; letter-spacing: 0.03em; line-height: 1.15;
    color: #D92B24;
    text-shadow: -1.5px -1.5px 0 #1A0B0B, 1.5px -1.5px 0 #1A0B0B, -1.5px 1.5px 0 #1A0B0B, 1.5px 1.5px 0 #1A0B0B, 0 3px 0 #1A0B0B;
    transform: rotate(-1.5deg);
  }
  .heart { color: #FF6B62; }
  .icon { font-size: 58px; line-height: 1; margin-bottom: 14px; }
  h1 { margin: 0; font-size: 20px; font-weight: 900; color: #1A0E11; line-height: 1.35; }
  .sub { margin: 8px 0 0; font-size: 14px; font-weight: 700; color: #AD1813; }
  .desc { margin: 16px 0 0; font-size: 13px; line-height: 1.6; color: #6B4A4C; }
  .note { margin: 12px 0 0; font-size: 12px; color: #8A5F61; }
</style>
</head>
<body>
  <main class="card">
    <p class="logo">LUCKY 4-CUT <span class="heart">♥</span></p>
    <div class="icon">⏰</div>
    <h1>링크가 만료되었거나 삭제되었어요</h1>
    <p class="sub">(12시간 자동 삭제)</p>
    <p class="desc">사진은 업로드 후 12시간이 지나면 자동으로 삭제돼요.<br />새로 촬영해서 다시 받아 주세요!</p>
    ${extra}
  </main>
</body>
</html>`;
}

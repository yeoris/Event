/* Lucky 4TO Booth — 새 UI (분리 모듈) · 2026-12-31
 * 기존 4컷 앱(/index.html)은 수정하지 않습니다. 카메라·4회 촬영·합성 JPEG·QR 업로드 로직은
 * 기존 앱의 동작을 그대로 옮겨 와 새 UI에 연결했습니다.
 *
 * 검토용 주소 옵션 (실제 운영 흐름에는 영향 없음)
 *   ?screen=camera            커튼을 건너뛰고 촬영 화면부터
 *   ?screen=print             출력 화면 레이어 미리보기 (빈 4컷, 저장·업로드 안 함)
 *   ?layout=2x2               2×2 프레임으로 시작
 *   ?stickers=A | B           사용자 배치 후보 A/B 스티커 레이어 표시 (미확정이라 기본은 표시 안 함)
 */
(function () {
  'use strict';

  /* ───────── 설정 (기존 앱과 동일) ───────── */
  const UPLOAD_API_BASE = 'https://lucky-4cut-worker.lucky4cut-yeoris.workers.dev';
  const EXPORT_MIME = 'image/jpeg';
  const EXPORT_QUALITY = 0.95;
  const CAMERA_CONSTRAINT_ATTEMPTS = [
    { video: { facingMode: 'user', width: { ideal: 1920, min: 1280 }, height: { ideal: 1080, min: 720 } }, audio: false },
    { video: { facingMode: 'user', width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false },
    { video: { facingMode: 'user' }, audio: false }
  ];
  const THEME = { bg: '#AD1813', ink: '#FFFFFF', label: 'LUCKY 4-CUT ♥' }; // 기본 테마 Cherry Red

  const params = new URLSearchParams(location.search);
  const $ = (id) => document.getElementById(id);

  /* ───────── 화면 요소 ───────── */
  const camScreen = $('cam'), printScreen = $('print');
  const video = $('video'), countdownEl = $('countdown'), flashEl = $('flash');
  const camMsg = $('cam-msg'), camMsgText = $('cam-msg-text');
  const shotLabel = $('shot-label'), thumbs = Array.from($('thumbs').children);
  const shutter = $('shutter'), pencil = $('pencil');
  const timerBtns = Array.from(document.querySelectorAll('[data-timer]'));
  const layoutBtns = Array.from(document.querySelectorAll('[data-layout]'));

  let layout = params.get('layout') === '2x2' ? '2x2' : '1x4';
  let timerSec = 3;
  let stream = null, cameraPromise = null;
  let shooting = false, shotCount = 0, seqToken = 0;
  const shots = [null, null, null, null];

  /* ═════════ 1) 커튼 V3 (motion/index.html 동작 그대로) ═════════ */
  const stage = $('stage'), canvas = $('cloth'), ctx = canvas.getContext('2d'), startBtn = $('start');
  const imgs = {};
  let W, H, clock = 0, playing = false, frame = 0, idle, grip, curtainReady = false;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
  async function load(name, path) { const im = new Image(); im.src = path; await im.decode(); imgs[name] = im; }
  function cropCover(im) {
    const dest = document.createElement('canvas'); dest.width = W; dest.height = H;
    const c = dest.getContext('2d'), s = Math.max(W / im.width, H / im.height);
    c.drawImage(im, (W - im.width * s) / 2, (H - im.height * s) / 2, im.width * s, im.height * s); return dest;
  }
  function resize() {
    if (!curtainReady) return;
    W = Math.max(2, Math.round(stage.clientWidth * Math.min(devicePixelRatio, 2)));
    H = Math.max(2, Math.round(stage.clientHeight * Math.min(devicePixelRatio, 2)));
    canvas.width = W; canvas.height = H; idle = cropCover(imgs.idle); grip = cropCover(imgs.grip);
    if (!playing) draw(-1);
  }
  function widthOfGap(u, y) {
    const mid = .49; const delay = y < mid ? .22 * (mid - y) / mid : .34 * (y - mid) / (1 - mid);
    const local = ease((u - .64 - delay) / (.96 + delay * .2)), base = .12 + .88 * Math.exp(-Math.pow((y - mid) / .31, 2));
    const follow = ease((u - 1.24) / .64), profile = base + follow * (y < mid ? .18 : .48) * (1 - base);
    return W / 2 * .98 * profile * local;
  }
  function put(im, x, y, width, alpha = 1) { ctx.globalAlpha = alpha; ctx.drawImage(im, x, y, width, width * im.height / im.width); ctx.globalAlpha = 1; }
  function fabricRows(src, u, alpha) {
    ctx.globalAlpha = alpha;
    const strip = Math.max(1, Math.round(H / 420));
    for (let y = 0; y < H; y += strip) {
      const ht = Math.min(strip, H - y), g = widthOfGap(u, (y + ht / 2) / H), left = W / 2 - g, right = W / 2 + g;
      if (left > .001) ctx.drawImage(src, 0, y, W / 2, ht, 0, y, left, ht + .25);
      if (W - right > .001) ctx.drawImage(src, W / 2, y, W / 2, ht, right, y, W - right, ht + .25);
    }
    ctx.globalAlpha = 1;
  }
  function draw(u) {
    ctx.clearRect(0, 0, W, H);
    const mix = ease((u - .48) / .24), fade = 1 - ease((u - 1.78) / .34);
    fabricRows(idle, u, fade); if (mix > 0) fabricRows(grip, u, mix * fade);
    const lw = W * .51;
    if (u >= 0) {
      for (const [delay, x, y, w] of [[.02, .07, .04, .12], [.1, .19, .17, .07], [.19, .82, .26, .10], [.27, .08, .67, .08]]) {
        const f = u - delay; if (f < 0 || u > 1.44) continue;
        put(imgs.star, W * x, H * y, W * w * (.7 + .3 * ease(f / .17)), ease(f / .17) * (1 - ease((u - 1.02) / .42)));
      }
      if (u > .24 && u < 1.85) {
        const p = ease((u - .24) / .33), hw = W * .27, ygrip = H * .49, g = widthOfGap(u, .49), leftEdge = W / 2 - g, rightEdge = W / 2 + g;
        const leftX = (leftEdge - hw * .91) * p - hw * (1 - p), rightX = (rightEdge - hw * .085) * p + W * (1 - p);
        const lh = hw * imgs.left.height / imgs.left.width, rh = hw * imgs.right.height / imgs.right.width, aa = 1 - ease((u - 1.67) / .18);
        put(imgs.left, leftX, ygrip - lh * .24, hw, aa); put(imgs.right, rightX, ygrip - rh * .24, hw, aa);
      }
    }
    put(imgs.logo, W * .245, H * .12, lw, 1 - ease((u - .68) / .28));
  }
  function tick(now) {
    const u = (now - clock) / 1000; draw(u);
    if (u < 2.16) frame = requestAnimationFrame(tick);
    else { playing = false; ctx.clearRect(0, 0, W, H); window.dispatchEvent(new CustomEvent('4to:camera-ready')); }
  }
  async function initCurtain() {
    await Promise.all([
      load('idle', 'assets/intro/curtain-idle.png'), load('grip', 'assets/intro/curtain.png'), load('logo', 'assets/intro/logo.png'),
      load('left', 'assets/intro/hand-left.png'), load('right', 'assets/intro/hand-right.png'), load('star', 'assets/intro/starburst.svg')
    ]);
    curtainReady = true; resize();
    window.addEventListener('resize', resize);
  }
  startBtn.addEventListener('click', () => {
    if (playing || !curtainReady) return;
    stage.classList.add('play'); startBtn.disabled = true;
    // 커튼 탭 = 카메라 화면 진입. 촬영 시작과는 분리 (셔터를 눌러야 촬영)
    showCamera();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { ctx.clearRect(0, 0, W, H); window.dispatchEvent(new CustomEvent('4to:camera-ready')); return; }
    playing = true; clock = performance.now(); frame = requestAnimationFrame(tick);
  });
  window.addEventListener('4to:camera-ready', () => stage.classList.add('done'));
  function resetCurtain() {
    cancelAnimationFrame(frame); playing = false;
    stage.classList.remove('play', 'done'); startBtn.disabled = false;
    if (curtainReady) draw(-1);
  }

  /* ═════════ 2) 촬영 화면 ═════════ */
  function setLayout(next) {
    layout = next;
    camScreen.dataset.layout = layout;
    layoutBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.layout === layout)));
  }
  function setTimer(sec) {
    timerSec = sec;
    timerBtns.forEach((b) => b.setAttribute('aria-checked', String(Number(b.dataset.timer) === sec)));
    placePencil();
  }
  function placePencil() {
    const btn = timerBtns.find((b) => Number(b.dataset.timer) === timerSec);
    if (!btn || camScreen.hidden) return;
    pencil.style.left = (btn.offsetLeft + btn.offsetWidth / 2) + 'px';
  }
  function updateShotLabel() {
    const n = Math.min(4, shotCount + (shotCount < 4 ? 1 : 0));
    shotLabel.innerHTML = 'SHOT<span class="gap"></span>' + String(n).padStart(2, '0') + '/04';
  }
  function setControlsLocked(locked) {
    shutter.disabled = locked;
    timerBtns.forEach((b) => { b.disabled = locked; });
    layoutBtns.forEach((b) => { b.disabled = locked; });
    camScreen.classList.toggle('shooting', locked);
  }
  timerBtns.forEach((b) => b.addEventListener('click', () => { if (!shooting) setTimer(Number(b.dataset.timer)); }));
  layoutBtns.forEach((b) => b.addEventListener('click', () => { if (!shooting) setLayout(b.dataset.layout); }));
  window.addEventListener('resize', placePencil);

  function showCamera() {
    camScreen.hidden = false;
    setLayout(layout); setTimer(timerSec); clearShots(); updateShotLabel();
    requestAnimationFrame(placePencil);
    prepareCamera();
  }

  /* 카메라 권한 가드: 권한 + 실제 비디오 프레임이 준비된 뒤에만 촬영 */
  function isPermissionError(err) {
    const n = err && err.name; return n === 'NotAllowedError' || n === 'PermissionDeniedError' || n === 'SecurityError';
  }
  function cameraLive() {
    return !!stream && stream.getVideoTracks().some((t) => t.readyState === 'live') &&
      video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0;
  }
  function showCamMessage(text) { camMsgText.textContent = text; camMsg.classList.remove('hidden'); }
  function hideCamMessage() { camMsg.classList.add('hidden'); }
  function stopStream() {
    if (stream) stream.getTracks().forEach((t) => { try { t.stop(); } catch (_) {} });
    stream = null; video.srcObject = null;
  }
  function waitForFrame(timeoutMs) {
    if (cameraLive()) return Promise.resolve(true);
    return new Promise((resolve) => {
      let done = false;
      const finish = () => { if (done) return; done = true; video.removeEventListener('loadeddata', check); video.removeEventListener('playing', check); resolve(cameraLive()); };
      const check = () => { if (cameraLive()) finish(); };
      video.addEventListener('loadeddata', check); video.addEventListener('playing', check);
      setTimeout(finish, timeoutMs);
    });
  }
  async function ensureCamera() {
    if (stream && stream.getVideoTracks().some((t) => t.readyState === 'live')) return { ok: true };
    if (cameraPromise) return cameraPromise;
    cameraPromise = (async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return { ok: false, reason: 'unsupported' };
      let lastErr = null;
      for (const c of CAMERA_CONSTRAINT_ATTEMPTS) {
        try {
          stream = await navigator.mediaDevices.getUserMedia(c);
          stream.getVideoTracks().forEach((t) => t.addEventListener('ended', onTrackEnded));
          video.srcObject = stream;
          try { await video.play(); } catch (_) {}
          return { ok: true };
        } catch (err) {
          lastErr = err;
          if (isPermissionError(err)) return { ok: false, reason: 'denied' };
        }
      }
      return { ok: false, reason: 'unavailable', error: lastErr };
    })();
    try { return await cameraPromise; } finally { cameraPromise = null; }
  }
  function onTrackEnded() {
    stopStream();
    if (shooting) abortSequence();
    if (!camScreen.hidden) showCamMessage('카메라 연결이 끊겼어요. 다시 시도해 주세요.');
  }
  async function prepareCamera() {
    showCamMessage('카메라를 준비하고 있어요');
    shutter.disabled = true;
    const res = await ensureCamera();
    if (!res.ok) {
      showCamMessage(res.reason === 'denied'
        ? '카메라 권한이 필요해요. 브라우저 주소창이나 기기 설정에서 카메라를 허용한 뒤 다시 시도해 주세요.'
        : '카메라를 사용할 수 없어요. 다른 앱이 카메라를 쓰고 있는지 확인한 뒤 다시 시도해 주세요.');
      return false;
    }
    const ready = await waitForFrame(4000);
    if (!ready) { showCamMessage('카메라 화면이 아직 준비되지 않았어요. 다시 시도해 주세요.'); return false; }
    hideCamMessage(); if (!shooting) shutter.disabled = false;
    return true;
  }
  $('cam-retry').addEventListener('click', () => { stopStream(); prepareCamera(); });
  $('cam-msg-back').addEventListener('click', goHome);
  $('cam-back').addEventListener('click', goHome);
  $('cam-menu').addEventListener('click', () => { /* 테마 선택 UI는 오늘 데모에서 숨김·보류 */ });

  /* 촬영 (기존 앱 로직: 보이는 비율 그대로 크롭, 거울 반전, 인화급 HD) */
  function captureCroppedFrame() {
    const vw = video.videoWidth, vh = video.videoHeight;
    const targetRatio = layout === '1x4' ? (16 / 10) : (4 / 5);
    let sx = 0, sy = 0, sw = vw, sh = vh;
    if (vw / vh > targetRatio) { sw = vh * targetRatio; sx = (vw - sw) / 2; } else { sh = vw / targetRatio; sy = (vh - sh) / 2; }
    const desiredCw = layout === '1x4' ? 1600 : 1200;
    const cw = Math.max(1, Math.min(desiredCw, Math.round(sw))), ch = Math.round(cw / targetRatio);
    const c = document.createElement('canvas'); c.width = cw; c.height = ch;
    const x = c.getContext('2d');
    x.translate(cw, 0); x.scale(-1, 1);
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(video, sx, sy, sw, sh, 0, 0, cw, ch);
    return c;
  }
  function clearShots() {
    for (let i = 0; i < 4; i++) shots[i] = null;
    shotCount = 0;
    thumbs.forEach((t) => { t.style.backgroundImage = ''; });
  }
  function abortSequence() {
    seqToken++; shooting = false; countdownEl.classList.add('hidden');
    clearShots(); updateShotLabel(); setControlsLocked(false); shutter.disabled = !cameraLive();
  }
  function wait(ms, token) { return new Promise((r) => setTimeout(() => r(token === seqToken), ms)); }

  shutter.addEventListener('click', async () => {
    if (shooting) return;
    if (!cameraLive()) { // 준비 안 된 카메라로는 절대 촬영하지 않음
      const ok = await prepareCamera();
      if (!ok) return;
    }
    shooting = true; const token = ++seqToken;
    setControlsLocked(true); clearShots(); updateShotLabel();
    while (shotCount < 4) {
      for (let left = timerSec; left > 0; left--) {
        countdownEl.textContent = String(left); countdownEl.classList.remove('hidden');
        if (!(await wait(1000, token))) return;
      }
      countdownEl.classList.add('hidden');
      if (!cameraLive()) { abortSequence(); showCamMessage('카메라 화면이 끊겼어요. 다시 시도해 주세요.'); return; }
      flashEl.classList.add('on'); setTimeout(() => flashEl.classList.remove('on'), 160);
      const shot = captureCroppedFrame();
      shots[shotCount] = shot;
      thumbs[shotCount].style.backgroundImage = 'url(' + shot.toDataURL('image/jpeg', 0.6) + ')';
      shotCount++; updateShotLabel();
      if (!(await wait(650, token))) return;
    }
    shooting = false;
    showPrint(renderStrip(), false);
  });

  /* 합성 (기존 앱 renderStrip 규격 그대로: 1×4 = 1080×3060, 2×2 = 1440×1982) */
  function renderStrip() {
    const c = document.createElement('canvas'), s = c.getContext('2d');
    if (layout === '1x4') {
      c.width = 1080; c.height = 3060;
      s.imageSmoothingEnabled = true; s.imageSmoothingQuality = 'high';
      s.fillStyle = THEME.bg; s.fillRect(0, 0, 1080, 3060);
      s.fillStyle = THEME.ink; s.font = 'bold 68px sans-serif'; s.textAlign = 'center'; s.fillText(THEME.label, 540, 135);
      for (let i = 0; i < 4; i++) {
        const y = 198 + i * 653;
        s.fillStyle = 'rgba(0,0,0,0.24)'; s.fillRect(72, y, 936, 603);
        if (shots[i]) s.drawImage(shots[i], 72, y, 936, 603);
      }
      s.fillStyle = THEME.ink; s.font = 'bold 45px sans-serif'; s.fillText('12H AUTO DELETE', 540, 2952);
    } else {
      c.width = 1440; c.height = 1982;
      s.imageSmoothingEnabled = true; s.imageSmoothingQuality = 'high';
      s.fillStyle = THEME.bg; s.fillRect(0, 0, 1440, 1982);
      s.fillStyle = THEME.ink; s.font = 'bold 64px sans-serif'; s.textAlign = 'center'; s.fillText(THEME.label, 720, 128);
      const pos = [[76, 186], [746, 186], [76, 1014], [746, 1014]];
      for (let i = 0; i < 4; i++) {
        const [x, y] = pos[i];
        s.fillStyle = 'rgba(0,0,0,0.24)'; s.fillRect(x, y, 618, 780);
        if (shots[i]) s.drawImage(shots[i], x, y, 618, 780);
      }
      s.fillStyle = THEME.ink; s.font = 'bold 42px sans-serif'; s.fillText('12H AUTO DELETE', 720, 1906);
    }
    return c;
  }

  /* ═════════ 3) 출력 화면 (레이어 구조만 · 배치 보류) ═════════ */
  const paper = $('p-paper'), saveBtn = $('p-save'), qrCanvas = $('qr-canvas'), qrStatus = $('qr-status'), qrRetry = $('qr-retry'), qrLabel = $('qr-label');
  let resetTimer = null, qrSession = 0, uploadAbort = null, currentStrip = null;

  async function showPrint(strip, isPreview) {
    currentStrip = strip;
    const url = strip.toDataURL(EXPORT_MIME, EXPORT_QUALITY);
    camScreen.hidden = true; printScreen.hidden = false;
    // 사진지 크기: 배출구 슬롯 안쪽 폭 이하, 바닥은 시안처럼 약 1250px 선
    const box = printScreen.querySelector('.box');
    const u = box.clientWidth / 941;
    const maxW = 394 * u, maxH = (1250 - 467) * u;
    const ratio = strip.width / strip.height;
    let w = maxW, h = w / ratio; if (h > maxH) { h = maxH; w = h * ratio; }
    paper.style.width = w + 'px'; paper.style.height = h + 'px';
    paper.classList.remove('out');
    paper.src = url;
    try { await paper.decode(); } catch (_) {}
    requestAnimationFrame(() => requestAnimationFrame(() => paper.classList.add('out')));
    if (isPreview) {
      saveBtn.removeAttribute('href'); saveBtn.classList.add('hidden');
      qrStatus.textContent = '검토용 미리보기예요. 저장·업로드는 하지 않아요.';
      clearQr('미리보기'); return;
    }
    saveBtn.classList.remove('hidden'); saveBtn.href = url;
    startResetCountdown();
    setupQr(++qrSession);
  }
  function startResetCountdown() {
    let left = 90; const el = $('p-timer'); el.textContent = left + '초 후 처음으로';
    clearInterval(resetTimer);
    resetTimer = setInterval(() => { left--; if (left <= 0) { goHome(); return; } el.textContent = left + '초 후 처음으로'; }, 1000);
  }
  $('p-restart').addEventListener('click', goHome);
  // 안드로이드 앱(Lucky 4TO Booth APK) 안에서는 '기기에 저장'을 갤러리 저장으로 연결
  saveBtn.addEventListener('click', (e) => {
    if (window.Lucky4TO && typeof window.Lucky4TO.saveImage === 'function' && saveBtn.href) {
      e.preventDefault();
      window.Lucky4TO.saveImage(saveBtn.getAttribute('href'));
    }
  });
  qrRetry.addEventListener('click', () => setupQr(++qrSession));

  async function setupQr(session) {
    if (uploadAbort) { try { uploadAbort.abort(); } catch (_) {} }
    qrRetry.classList.add('hidden'); clearQr('QR 생성 중...');
    qrLabel.textContent = 'QR 스캔 → 사진 다운로드';
    qrStatus.textContent = '사진을 올리고 QR을 만드는 중...';
    const controller = new AbortController(); uploadAbort = controller;
    const to = setTimeout(() => { try { controller.abort(); } catch (_) {} }, 20000);
    try {
      const blob = await new Promise((res, rej) => currentStrip.toBlob((b) => b ? res(b) : rej(new Error('JPEG 변환 실패')), EXPORT_MIME, EXPORT_QUALITY));
      if (session !== qrSession) return;
      const r = await fetch(UPLOAD_API_BASE + '/api/upload', { method: 'POST', headers: { 'Content-Type': EXPORT_MIME }, body: blob, signal: controller.signal, mode: 'cors', cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const data = await r.json();
      if (!data || typeof data.url !== 'string' || !/^https?:\/\//.test(data.url)) throw new Error('다운로드 주소 없음');
      if (session !== qrSession) return;
      drawQr(data.url);
      qrStatus.textContent = '휴대폰 카메라로 QR을 스캔하면 사진을 받을 수 있어요. 링크는 12시간 뒤 자동 삭제돼요.';
    } catch (err) {
      if (session !== qrSession) return;
      clearQr('QR 생성 실패');
      qrStatus.textContent = (err && err.name === 'AbortError')
        ? '응답이 늦어 QR 만들기를 멈췄어요. 다시 시도하거나 기기에 저장해 주세요.'
        : 'QR을 만들지 못했어요. 네트워크를 확인하고 다시 시도하거나 기기에 저장해 주세요.';
      qrRetry.classList.remove('hidden');
    } finally { clearTimeout(to); if (uploadAbort === controller) uploadAbort = null; }
  }
  function clearQr(msg) {
    const c = qrCanvas.getContext('2d'); qrCanvas.width = 196; qrCanvas.height = 196;
    c.fillStyle = '#fff'; c.fillRect(0, 0, 196, 196);
    if (msg) { c.fillStyle = '#8a7a7c'; c.font = '700 18px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(msg, 98, 98); }
  }
  // 내장 qrcode-generator만 사용 (외부 QR 서비스로 링크를 보내지 않음)
  function drawQr(text) {
    const qr = window.qrcode(0, 'M'); qr.addData(text); qr.make();
    const count = qr.getModuleCount(), MARGIN = 4, total = count + MARGIN * 2;
    const px = Math.round(230 * Math.min(Math.max(window.devicePixelRatio || 1, 1), 3));
    qrCanvas.width = px; qrCanvas.height = px;
    const cell = Math.floor(px / total), off = Math.floor((px - cell * total) / 2), c = qrCanvas.getContext('2d');
    c.fillStyle = '#fff'; c.fillRect(0, 0, px, px); c.fillStyle = '#000';
    for (let r = 0; r < count; r++) for (let k = 0; k < count; k++) if (qr.isDark(r, k)) c.fillRect(off + (k + MARGIN) * cell, off + (r + MARGIN) * cell, cell, cell);
  }

  /* 스티커 레이어: 사용자 배치 JSON(편집기 V4 형식)만 사용. 미확정이라 ?stickers=A|B 일 때만 표시 */
  async function loadStickers(which) {
    const layer = $('p-stickers'); layer.innerHTML = '';
    if (which !== 'A' && which !== 'B') return;
    let data;
    try { data = await (await fetch('layouts/' + which + '.json', { cache: 'no-store' })).json(); } catch (e) { console.warn('[4TO] 스티커 JSON 읽기 실패', e); return; }
    const list = Array.isArray(data && data.stickers) ? data.stickers.slice() : [];
    list.sort((a, b) => (Number(a.z) || 0) - (Number(b.z) || 0));
    for (const s of list) {
      const ok = typeof s.key === 'string' && /^[A-Za-z0-9]+$/.test(s.key) && [s.x, s.y, s.scale, s.angle].every((v) => Number.isFinite(Number(v))) && Number(s.scale) > 0;
      if (!ok) { console.warn('[4TO] 스티커 항목 건너뜀', s); continue; }
      const img = new Image();
      img.alt = ''; img.decoding = 'async';
      img.onerror = () => { console.warn('[4TO] 알 수 없는 스티커 key 건너뜀:', s.key); img.remove(); };
      img.onload = () => {
        const sw = Number(s.scale) * 100; // % of stage width
        img.style.width = sw + '%';
        // 가운데 좌표(0~1)를 스테이지(941×1672 비율 박스)에 매핑, 시계방향 회전
        img.style.left = (Number(s.x) * 100) + '%';
        img.style.top = (Number(s.y) * 100) + '%';
        img.style.transform = 'translate(-50%,-50%) rotate(' + Number(s.angle) + 'deg)';
      };
      img.src = 'assets/stickers/' + s.key + '.png';
      layer.appendChild(img);
    }
  }

  /* ═════════ 공통: 처음으로 ═════════ */
  function goHome() {
    clearInterval(resetTimer); qrSession++;
    if (uploadAbort) { try { uploadAbort.abort(); } catch (_) {} uploadAbort = null; }
    if (shooting) abortSequence();
    clearShots(); currentStrip = null;
    paper.removeAttribute('src'); paper.classList.remove('out'); saveBtn.removeAttribute('href');
    printScreen.hidden = true; camScreen.hidden = true;
    stopStream(); // 다음 참가자 시작 전 카메라를 닫음
    resetCurtain();
  }

  // 안드로이드 뒤로가기: 촬영·출력 화면이면 처음으로, 커튼 화면이면 앱이 처리
  window.lucky4toBack = function () {
    if (!camScreen.hidden || !printScreen.hidden) { goHome(); return true; }
    return false;
  };

  /* ═════════ 시작 ═════════ */
  loadStickers(params.get('stickers'));
  initCurtain().catch((e) => console.error('[4TO] 커튼 에셋 로드 실패', e));
  const screenParam = params.get('screen');
  if (screenParam === 'camera') {
    stage.classList.add('done'); showCamera();
  } else if (screenParam === 'print') {
    stage.classList.add('done'); setLayout(layout); showPrint(renderStrip(), true);
  }
})();

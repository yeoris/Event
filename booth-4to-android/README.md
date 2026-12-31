# Lucky 4TO Booth — 안드로이드 앱 (APK)

`../booth-4to/` 화면을 앱 안에 내장해 여는 WebView 앱입니다. 화면 파일은 앱 내부 주소
`https://appassets.androidplatform.net/booth/`로 열려서 인터넷 없이도 화면이 뜨고 카메라가 동작합니다.
QR 다운로드만 기존 Worker 서버를 인터넷으로 씁니다.

- 세로 고정 · 전체 화면 · 화면 꺼짐 방지
- 카메라 권한은 앱이 요청 → 화면의 카메라에 연결
- '기기에 저장'은 갤러리 `사진 > Lucky4TO` 폴더에 JPEG 저장
- 뒤로가기: 촬영·출력 화면이면 처음 화면으로
- 최소 Android 7.0 (API 24), target 34

## 빌드
`build.sh` (aapt · javac · dalvik-exchange · zipalign) 후 `apksigner`로 서명. 서명 키는 저장소에 넣지 않습니다.

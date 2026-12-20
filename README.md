# 📼 테이프 다이어리

폰에 저장된 음원을, 카세트테이프를 덱에 꽂아 듣는 것처럼 재생하는 안드로이드 음악 앱입니다.

- **웹 미리보기**: https://marvel090510-netizen.github.io/tape-diary/
- **APK 바로 받기 (1차 debug)**: https://marvel090510-netizen.github.io/tape-diary/apk/tape-diary-debug.apk (약 5.9MB · Android 7.0 이상)

## 정한 것

- 음원 파일 하나 = 카세트 한 개. 스트리밍·다운로드 없음, A면/B면 뒤집기 없음.
- 분위기: 우드톤 80년대 — 나무 결 목재 패널 + 크림색 패널 + 크롬 버튼.
- 화면 흐름
  1. **목록 화면**: 위쪽에 덱 슬롯, 아래쪽에 카세트가 옆으로 줄지어 있어 관성 스크롤로 넘어감.
  2. 카세트를 **위로 밀어 올리면(스와이프 업)** 덱 슬롯으로 쏙 끼워지는 애니메이션 → 재생 화면.
  3. **재생 화면**: 화면 전체가 덱. 릴 두 개가 재생 속도에 맞춰 돌고, 진행되면 왼쪽 릴 테이프가 줄고 오른쪽이 늘어남. VU 미터가 음량에 따라 움직임. 크롬 버튼(재생·일시정지·정지·되감기·빨리감기·꺼내기).
  4. 카세트를 **아래로 스와이프**하거나 `꺼내기` 버튼을 누르면 테이프가 빠져나와 목록으로 돌아감.
  5. 되감기·빨리감기 기계음(Web Audio 자체 합성), 케이스 열기 애니메이션, 라벨 꾸미기(제목·색, localStorage 저장).

## 구성

```
web/                 웹 UI 1차 결과물 (빌드 도구 없음 · index.html을 그대로 열어도 동작)
  index.html
  style.css
  app.js
  assets/wood.svg
android/             안드로이드 껍데기 (Kotlin · Gradle Kotlin DSL · WebView + Media3 ExoPlayer)
  app/src/main/java/com/tape/diary/...
.github/workflows/
  pages.yml          web/ → GitHub Pages 자동 배포
  android.yml        debug APK 빌드 + artifact 업로드, 태그/수동 실행 시 Release 첨부
```

## 데모 모드와 안드로이드 브리지

- 브라우저에서 열면 **데모 모드**로 동작합니다. 무음 데모 테이프 6개가 기본으로 있고, `음원 추가` 버튼(`<input type="file" accept="audio/*">`)으로 고른 실제 음원은 카세트로 추가되어 재생됩니다.
- 안드로이드 WebView에서는 `window.NativePlayer` 브리지가 있으면 MediaStore 음원 목록과 ExoPlayer 재생을 사용합니다.

| 방향 | 이름 | 내용 |
|---|---|---|
| JS → Native | `requestPermission()` | 음원 접근 권한 요청 (`READ_MEDIA_AUDIO` / API 32 이하 `READ_EXTERNAL_STORAGE`) |
| JS → Native | `listTracks()` | MediaStore 음원 목록 JSON 문자열 |
| JS → Native | `playTrack(id)` / `pause()` / `resume()` / `stop()` / `seekTo(ms)` | ExoPlayer 제어 |
| JS → Native | `getPosition()` / `getDuration()` | 진행 상태(ms) |
| Native → JS | `window.TapeNative.onTracks(json)` | 권한 허용 후 음원 목록 |
| Native → JS | `window.TapeNative.onState(json)` | 재생 상태 `{status, position, duration, trackId}` |
| Native → JS | `window.TapeNative.onLevel(l, r)` | VU 미터용 좌/우 음량 레벨(0~1) |
| Native → JS | `window.TapeNative.onError(msg)` | 오류 메시지 |

## APK 받기·설치

1. 폰에서 https://marvel090510-netizen.github.io/tape-diary/apk/tape-diary-debug.apk 를 열어 내려받습니다. (저장소의 `docs/apk/tape-diary-debug.apk` 와 같은 파일)
2. 내려받은 APK를 열면 처음 한 번 "출처를 알 수 없는 앱" 설치 허용을 켭니다(설정 → 보안 → 출처를 알 수 없는 앱, 또는 파일 앱 안내에 따라 허용).
3. 앱을 열고 **음원 접근 권한**(Android 13 이상: 오디오 파일 / 그 이하: 저장소)과 **알림 권한**을 허용하면 폰에 저장된 음원이 카세트로 나타납니다.
4. 카세트를 위로 밀어 넣어 재생하고, 아래로 밀거나 꺼내기로 뺍니다.

### 빌드 방식

- `android/` 모듈은 Gradle 8.14.3 + AGP 8.13.2 + Kotlin 2.2.21 + Media3 1.11.1, compileSdk/targetSdk 36 · minSdk 24로 설정되어 있습니다.
- `.github/workflows/android.yml` 은 push 시 debug APK를 빌드해 artifact 업로드, 태그(`v*`)·수동 실행 시 Release에 APK를 첨부하도록 작성되어 있습니다. (Pickle GitHub 앱 토큰에 Workflows 권한이 없어 이 워크플로 파일은 아직 푸시하지 못했고, 1차 APK는 같은 설정으로 로컬 Gradle 빌드해서 만들었습니다.)
- 로컬 빌드 명령: `cd android && gradle assembleDebug` (JDK 17, Android SDK Platform 36, Build-Tools 36.0.0 필요)

## 로컬 미리보기

`web/index.html`을 브라우저로 열면 바로 동작합니다(빌드 과정 없음).

## 2·3차에 남긴 것

- 안드로이드 실기기 설치·권한·재생·알림 컨트롤·백그라운드 재생 실측 확인
- MediaStore 정렬 기준 선택(최근 추가순 / 이름순 / 폴더별)과 검색
- 잠금화면·알림창 모양 다듬기, 이어폰 버튼 동작 확인
- 앱 아이콘·스플래시·배포용 릴리스 키

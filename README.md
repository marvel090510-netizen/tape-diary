# 📼 테이프 다이어리

폰에 저장된 음원을, 카세트테이프를 덱에 꽂아 듣는 것처럼 재생하는 안드로이드 음악 앱입니다.

- **웹 미리보기 (2차 다크 덱)**: https://marvel090510-netizen.github.io/tape-diary/
- **APK 바로 받기 (2차 debug)**: https://marvel090510-netizen.github.io/tape-diary/apk/tape-diary-debug.apk (Android 7.0 이상)

## 2차 갈아엎기 (2026-12-20) — 화면·애니메이션

1차 우드톤 화면을 접고 참고 앱 PocketCass(Dio Wang) 영상 기준의 **다크 메탈 덱**으로 다시 만들었습니다.

- **선반 목록**: 검은 유광 바닥 위에 테이프 케이스가 옆면(스파인)을 보이며 꽂혀 있고, 가로 스와이프(관성)로 넘어갑니다. 케이스는 3D 원근으로 돌아가며, 고른 한 개만 중앙으로 나와 라벨 정면을 보이고 아래에 반사가 비칩니다. 아래에 곡 제목·아티스트, 점 표시·`03 / 06`·좌우 화살표.
- **위로 밀어 삽입**: 중앙 케이스를 손가락으로 위로 끌어 올리면 그 케이스가 떠오르고, 일정 거리/속도를 넘기면 덱 앞 유리문이 아래로 열리고 → 테이프가 비스듬히 떠올라 유리 앞을 스치며 슬롯에 꽂히고 → `INDEX` 종이 카드가 슥 올라오고 → 유리문이 덮이며 철컥 잠기고 LED가 켜집니다.
- **재생 화면**: 화면 전체가 다크 메탈 덱. 유리문 너머로 테이프가 보이고 릴 두 개가 감긴 양에 반비례한 속도로 돌며 진행률에 따라 왼쪽 팩이 줄고 오른쪽이 늘어납니다. VU 미터 두 바늘, 시간·진행 막대, 하단 전송 버튼 다섯 개(되감기 `◀◀`·재생/일시정지 `▶`·정지 `■`·빨리감기 `▶▶`·꺼내기 `▲`)와 LED.
- **꺼내기**: `▲` 버튼 또는 덱 창을 아래로 스와이프하면 문이 열리고 테이프가 빠져나와 선반 중앙으로 돌아갑니다.
- **케이스 열기·라벨 꾸미기**: 케이스를 여는 애니메이션과 제목(18자)·8색 편집(키 `tapeDiary.labels.v1` 그대로).
- **2차 범위**: 이번에는 **화면 연출과 애니메이션만**입니다. 실제 음원 재생(MediaStore 목록·권한·ExoPlayer·파일 선택기·실제 오디오 VU)은 3차로 미뤘고, 데모 테이프(무음) 6개로만 동작합니다(진행·VU는 합성, 데모 시계는 2배속). `android/` Kotlin 코드와 `window.NativePlayer`/`window.TapeNative` 브리지 계약은 그대로 두었고, `app.js`의 `FEATURES.audio = true`와 네이티브 모드 진입 코드로 다시 켤 수 있게 남겨 두었습니다.

## 정한 것

- 음원 파일 하나 = 카세트 한 개. 스트리밍·다운로드 없음, A면/B면 뒤집기 없음.
- 분위기(2차): 거의 검정인 다크 메탈 덱, 빨강·크림 라벨의 테이프. (1차의 우드톤은 폐기)
- 화면 흐름 (2차)
  1. **선반 목록**: 검은 유광 바닥에 케이스 옆면(스파인)이 꽂혀 원근으로 늘어섬. 가로 스와이프 관성 스크롤, 중앙 케이스만 앞으로 나와 라벨 정면 + 바닥 반사.
  2. 케이스를 **위로 밀어 올리면** 유리문 열림 → 테이프가 비스듬히 떠올라 유리 앞을 스쳐 슬롯에 꽂힘 → INDEX 카드 상승 → 문 닫힘·잠금 → 재생 화면.
  3. **재생 화면**: 화면 전체가 다크 덱. 릴 두 개가 감긴 양에 반비례해 회전, 진행률에 따라 왼쪽 팩 감소·오른쪽 증가. VU 미터 두 바늘, 시간·진행 막대, 전송 버튼 5개(◀◀ ▶ ■ ▶▶ ▲) + LED.
  4. **꺼내기**: ▲ 버튼이나 덱 창 아래 스와이프 → 문 열림, 테이프가 선반으로 복귀.
  5. 되감기·빨리감기 기계음(Web Audio 합성 · 꾹 누르면 18배속, 짧게 탭하면 ±5초), 문 열림/닫힘·종이·딸깍 소리, 케이스 열기 애니메이션, 라벨 꾸미기(제목·8색, localStorage `tapeDiary.labels.v1` 저장).

## 구성

```
web/                 웹 UI 2차 결과물 (빌드 도구 없음 · index.html을 그대로 열어도 동작)
  index.html
  style.css
  app.js
android/             안드로이드 껍데기 (Kotlin · Gradle Kotlin DSL · WebView + Media3 ExoPlayer)
  app/src/main/java/com/tape/diary/...
.github/workflows/
  pages.yml          web/ → GitHub Pages 자동 배포
  android.yml        debug APK 빌드 + artifact 업로드, 태그/수동 실행 시 Release 첨부
docs/                GitHub Pages 배포본 (web/ 미러 + docs/apk/tape-diary-debug.apk)
```

## 데모 모드와 안드로이드 브리지

- 브라우저에서 열면 **데모 모드**로 동작합니다. 무음 데모 테이프 6개가 기본으로 있고, 2차에서는 애니메이션 확인용으로만 씁니다. 실제 음원 추가·재생(파일 선택기 `accept="audio/*"` · MediaStore · ExoPlayer)은 3차에 다시 붙입니다.
- 안드로이드 WebView에서는 `window.NativePlayer` 브리지가 있으면 네이티브 모드로 들어가는 입구가 그대로 남아 있습니다(2차에는 호출하지 않음 · 데모 모드로 동작).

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

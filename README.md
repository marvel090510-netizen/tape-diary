# 📼 테이프 다이어리

폰에 저장된 음원을, 카세트테이프를 덱에 꽂아 듣는 것처럼 재생하는 안드로이드 음악 앱입니다.

- **웹 미리보기 (3차 단일 화면)**: https://marvel090510-netizen.github.io/tape-diary/
- **APK 바로 받기 (3차 debug)**: https://marvel090510-netizen.github.io/tape-diary/apk/tape-diary-debug.apk (Android 7.0 이상)

## 3차 (2026-12-20) — 참고 영상과 1:1 단일 화면

2차에서 위/아래 화면을 나누고 VU 미터·진행 막대·하단 버튼을 넣었던 것을 접고, 참고 영상(PocketCass, `ScreenRecording_12-20-2026 21-47-30`)과 똑같은 **단일 상하 분할 화면**으로 다시 만들었습니다.

- **화면 분할**: 화면 전환 없이 항상 상단 44% = 테이프 선반, 하단 56% = 가로형 다크 메탈 카세트 덱.
- **상단 선반**
  - 헤더: 왼쪽 `테이프 다이어리` + 작은 `CASSETTE COLLECTION`, 오른쪽 `⚙` 설정.
  - 검은 유광 바닥 + 반사, 세로로 꽂힌 카세트 케이스 커버플로우. 양옆 케이스는 색깔 스파인(옆면)을 보이며 원근으로 물러나고, 가운데 선택된 케이스만 정면(빨강·크림 라벨, 파란 손글씨 제목, INDEX 열)으로 앞으로 나옵니다.
  - 선반 아래 바: 왼쪽 곡 제목·`알 수 없는 아티스트`, 오른쪽 `···`(설정·라벨 편집) · `01 / 06` · `‹` `›`.
- **하단 가로형 덱**
  - 화면 아래 절반을 채우는 가로형 다크 브러시드 메탈 덱 + 큰 직사각형 유리문(아래쪽 경첩, 앞으로 젖혀짐).
  - 빈 덱: 금속 백플레이트, `PocketCass` 각인, 스핀들 2개, 하단 롤러·캡스턴 메커니즘.
  - 테이프가 꽂히면 가로형 카세트가 유리창 너머로 보임: 크림 `INDEX` 칸의 파란 손글씨 제목, 빨간 띠의 `A`·투명 창(흰 톱니 릴 2개 회전 + 감긴 테이프 팩 좌→우 이동)·`NOISE REDUCTION ON/OFF`, 크림 띠의 `테이프 다이어리`/`TYPE I (NORMAL) POSITION → CHF60`.
  - 하단 전송 버튼 5개(`◀◀`, `▶`, `■`, `▶▶`, `⏏`)가 덱 맨 아래 가로로 붙어 있고, **재생 중에는 `▶`가 초록색 `||` + 하단 초록 LED 바로 바뀝니다.**
  - 2차의 VU 미터·진행 슬라이더·맨 아래 알약 버튼(`케이스 열기`·`라벨 꾸미기`)은 모두 제거했습니다.
- **애니메이션**
  - **선반 스크롤**: 가로 터치 스와이프(관성), `‹`/`›` 버튼, 이웃 케이스 탭으로 부드럽게 전환.
  - **삽입**: 가운데 케이스를 아래(덱 쪽)로 끌거나 위로 밀어 올리거나, 덱이 비어 있을 때 케이스를 톡 탭(또는 빈 덱에서 `▶`)하면 → 유리문이 아래 경첩을 축으로 열리고 → 가로 테이프가 위에서 큼직하게 내려와 슬롯에 쏙 안착(살짝 바운스) → 유리문이 덮이며 철컥(오버슈트 바운스 + 합성 효과음).
  - **꺼내기**: `⏏` 버튼 또는 덱 창 세로 스와이프 → 문이 열리고 테이프가 위로 빠져나와 선반으로 복귀, 문이 닫힘.
  - **재생 중 다른 곡 고르기**: 재생 중에 선반을 넘기거나 `‹`/`›`를 누르면 덱 안의 테이프 라벨이 새 곡으로 짧게 전환됩니다.
- **설정(⚙) · 라벨 편집**: 설정 시트에서 지금 고른 테이프의 제목(18자)·8색 팔레트를 바꿉니다(`localStorage` 키 `tapeDiary.labels.v1` 유지, 바꾼 색은 라벨 띠와 케이스 스파인에 함께 반영). `케이스 열기`로 케이스가 책처럼 열리는 모달도 그대로 있습니다.
- **3차 범위**: 이번에도 **화면 연출과 애니메이션만**입니다. 실제 음원 재생(MediaStore 목록·권한·ExoPlayer·파일 선택기)은 다음 차로 미뤘고, 데모 테이프(무음) 6개로 동작합니다(진행·릴은 합성, 데모 시계는 2배속). `android/` Kotlin 코드와 `window.NativePlayer`/`window.TapeNative` 브리지 계약은 그대로 두었고, `app.js`의 `FEATURES.audio = true`로 다시 켤 수 있게 남겨 두었습니다.

## 정한 것

- 음원 파일 하나 = 카세트 한 개. 스트리밍·다운로드 없음, A면/B면 뒤집기 없음.
- 분위기(3차): 참고 영상 기준의 거의 검정 단일 화면, 빨강·크림 라벨의 가로 테이프, 색깔 스파인의 세로 케이스 선반.
- 화면 흐름 (3차)
  1. **단일 화면**: 위 선반 + 아래 가로 덱. 화면 전환 없음.
  2. 선반에서 가운데 케이스를 **아래로 끌거나 위로 밀거나 톡 탭** → 문 열림 → 가로 테이프 내려와 안착 → 문 닫힘·철컥.
  3. **재생/일시정지**(`▶`/초록 `||`+LED), **정지**(`■`), **되감기·빨리감기**(`◀◀`/`▶▶` 꾹 누르면 18배속, 짧게 탭하면 ±5초), **꺼내기**(`⏏` 또는 덱 창 스와이프).
  4. 릴 두 개가 감긴 양에 반비례해 회전하고, 진행률에 따라 왼쪽 팩이 줄고 오른쪽이 늘어남.
  5. 문 열림/닫힘·종이·딸깍·모터·감기 기계음(Web Audio 합성), 케이스 열기 모달, 라벨 꾸미기(제목·8색, `tapeDiary.labels.v1` 저장).

## 구성

```
web/                 웹 UI 3차 결과물 (빌드 도구 없음 · index.html을 그대로 열어도 동작)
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

- 브라우저에서 열면 **데모 모드**로 동작합니다. 무음 데모 테이프 6개가 기본으로 있고, 3차에서는 애니메이션 확인용으로만 씁니다. 실제 음원 추가·재생(파일 선택기 `accept="audio/*"` · MediaStore · ExoPlayer)은 다음 차에 다시 붙입니다.
- 안드로이드 WebView에서는 `window.NativePlayer` 브리지가 있으면 네이티브 모드로 들어가는 입구가 그대로 남아 있습니다(3차에는 호출하지 않음 · 데모 모드로 동작).

| 방향 | 이름 | 내용 |
|---|---|---|
| JS → Native | `requestPermission()` | 음원 접근 권한 요청 (`READ_MEDIA_AUDIO` / API 32 이하 `READ_EXTERNAL_STORAGE`) |
| JS → Native | `listTracks()` | MediaStore 음원 목록 JSON 문자열 |
| JS → Native | `playTrack(id)` / `pause()` / `resume()` / `stop()` / `seekTo(ms)` | ExoPlayer 제어 |
| JS → Native | `getPosition()` / `getDuration()` | 진행 상태(ms) |
| Native → JS | `window.TapeNative.onTracks(json)` | 권한 허용 후 음원 목록 |
| Native → JS | `window.TapeNative.onState(json)` | 재생 상태 `{status, position, duration, trackId}` |
| Native → JS | `window.TapeNative.onLevel(l, r)` | 좌/우 음량 레벨(0~1) |
| Native → JS | `window.TapeNative.onError(msg)` | 오류 메시지 |

## APK 받기·설치

1. 폰에서 https://marvel090510-netizen.github.io/tape-diary/apk/tape-diary-debug.apk 를 열어 내려받습니다. (저장소의 `docs/apk/tape-diary-debug.apk` 와 같은 파일)
2. 내려받은 APK를 열면 처음 한 번 "출처를 알 수 없는 앱" 설치 허용을 켭니다(설정 → 보안 → 출처를 알 수 없는 앱, 또는 파일 앱 안내에 따라 허용).
3. 앱을 열면 데모 테이프 6개가 들어 있는 선반 화면이 뜹니다.
4. 카세트를 아래로 끌거나 위로 밀거나 톡 탭해 덱에 넣고, `▶`로 재생하고, `⏏`로 뺍니다.

### 빌드 방식

- `android/` 모듈은 Gradle 8.14.3 + AGP 8.13.2 + Kotlin 2.2.21 + Media3 1.11.1, compileSdk/targetSdk 36 · minSdk 24로 설정되어 있습니다.
- `.github/workflows/android.yml` 은 push 시 debug APK를 빌드해 artifact 업로드, 태그(`v*`)·수동 실행 시 Release에 APK를 첨부하도록 작성되어 있습니다. (Pickle GitHub 앱 토큰에 Workflows 권한이 없어 이 워크플로 파일은 아직 푸시하지 못했고, debug APK는 같은 설정으로 로컬 Gradle 빌드해서 만듭니다.)
- 로컬 빌드 명령: `cd android && gradle assembleDebug` (JDK 17, Android SDK Platform 36, Build-Tools 36.0.0 필요)

## 로컬 미리보기

`web/index.html`을 브라우저로 열면 바로 동작합니다(빌드 과정 없음).

## 다음 차에 남긴 것

- 안드로이드 실기기 설치·권한·재생·알림 컨트롤·백그라운드 재생 실측 확인
- 실제 음원 재생 연결: MediaStore 목록·권한·ExoPlayer·파일 선택기
- MediaStore 정렬 기준 선택(최근 추가순 / 이름순 / 폴더별)과 검색
- 잠금화면·알림창 모양 다듬기, 이어폰 버튼 동작 확인
- 앱 아이콘·스플래시·배포용 릴리스 키

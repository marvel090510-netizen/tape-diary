# 📼 테이프 다이어리

폰에 저장된 음원을, 카세트테이프를 덱에 꽂아 듣는 것처럼 재생하는 안드로이드 음악 앱입니다.

- **웹 미리보기 (4차 화이트 덱)**: https://marvel090510-netizen.github.io/tape-diary/
- **APK 바로 받기 (4차 debug)**: https://marvel090510-netizen.github.io/tape-diary/apk/tape-diary-debug.apk (Android 7.0 이상)

## 4차 (2026-12-21) — 시안 `IMG_1348`과 1:1, 화이트 실버 카세트 덱

3차의 다크 메탈 화면을 접고, 태겸 님이 보낸 시안 이미지(`attachments/2026-12-21/IMG_1348-...jpg`)와 똑같은 **응답하라 1972 · 화이트 실버 덱**으로 통째로 다시 만들었습니다.

- **화면 배치 (시안 그대로)**: 위 = 덱, 가운데 = 주황 도트 VFD, 아래 = 화이트 아크릴 선반. 390×844 디자인 스테이지를 화면 크기에 맞춰 통째로 스케일해 360×640 · 375×667 · 아이패드 1024×1366에서도 비율이 그대로 유지됩니다.
- **배경·상단 바**: 밝은 브러시드 알루미늄 패널(`#eef0f2`~`#dfe2e6`, 미세 금속 결, 노이즈). 왼쪽 세리프 음각 `응답하라 1972`, 오른쪽 메탈 로커 `POWER` 스위치(`I`/`O`)와 초록 `POWER` LED(누르면 전원 ON/OFF, 기본 ON).
- **덱 베이 (위쪽)**: 네 모서리 `+` 나사가 박힌 투명 아크릴 유리문(아래 경첩 `rotateX(-28deg)`, 투명도 1 유지), 그 아래 `FRONT LOADING · AUTO STOP` 음각. 안에는 가로형 투명 카세트 — `DITTA CASS`·`XMAS 60` 각인, 곡별 컬러풀 일러스트(한숨은 노을 서울 + 픽셀 도시), 톱니 릴 2개 회전과 테이프 팩 이동.
- **5개 실버 키**: `◀◀ REW` · `▶ PLAY` · `□ STOP` · `▶▶ FF` · `⏏ EJECT`. 밝은 은백색 무광 키캡에 얇은 어두운 아이콘 + 하단 영문 라벨.
  - 누르면 키캡이 3px 내려가고 그림자·하이라이트가 줄며 살짝 어두워졌다가, 손을 떼면 **85ms 스프링(오버슈트 `cubic-bezier(.28,1.85,.48,1)`)으로 원위치**합니다. 주변 베젤도 1px 함께 눌립니다.
  - `PLAY`는 재생 중 은은한 백색광 + `||` 아이콘, `STOP`은 동작 시 짧게 딸깍 비쳤다 꺼짐, `EJECT`는 문이 열려 있는 동안 눌린 상태 유지, `REW/FF`는 누르고 있는 동안 눌림 + 18배속 릴 회전.
- **주황 도트 매트릭스 VFD**: 양옆 원형 `〈` `〉` 트랙 버튼이 달린 검은 유리창. 폰트를 그대로 그리지 않고 2.4px 원형 도트 격자 마스크 + 스캔라인 + 발광(드롭섀도)·글래스 반사로 점을 찍습니다.
  - 위 줄 곡 제목, 아래 줄 `아티스트 |` + `02 / 07` + 18칸 이퀄라이저 막대.
  - **점등 연출**: 글자가 한 번에 뜨지 않고 왼쪽부터 26ms 간격으로 켜지며(0.95 → 0.12 → 1 깜빡임) 안정됩니다. 은은한 오렌지 번짐이 한 번 퍼집니다.
  - 곡이 바뀌면 이전 글자가 120ms 동안 흐려졌다 꺼지고 새 글자가 켜지며, `02 / 07` 카운터는 살짝 튀어 오릅니다.
  - 제목이 길면(예: `The End Of The World`) 아주 천천히(24px/s) 흘러가는 마퀴, 아티스트가 길면 자동으로 폭에 맞게 줄여 `02 / 07`과 겹치지 않습니다.
  - 이퀄라이저는 재생 중에만 사인파+랜덤으로 춤추고, 일시정지하면 천천히 감쇠하며, 전원 OFF면 도트가 0.2초 잔상을 남기고 꺼집니다.
- **화이트 아크릴 선반 (아래쪽)**: 세로로 선 투명 케이스 7개(가운데 정면, 양옆은 `rotateY(±46°)` 원근). 시안의 `The End Of The World` · `한숨 (Breathe)` · `Wink SELECTION`을 포함해 7개 데모 트랙 모두 고유한 컬러풀 SVG 표지와 스파인 제목(`02 · 한숨 (BREATHE) · 이하이`)을 가집니다. 가로 스와이프·이웃 케이스 탭·`〈` `〉` 버튼·키보드 좌우로 이동.
- **삽입·꺼내기**: 가운데 케이스를 위로 끌어올리거나(아래로도 가능) 톡 탭하면 → 유리문이 열리고 → 테이프가 선반에서 덱으로 상승해 안착(살짝 서스펜션) → 문이 닫히며 철컥. `⏏` 또는 덱 창 세로 스와이프로 꺼내면 문이 열리고 테이프가 아래로 빠져나와 문이 닫힙니다. 덱이 빈 상태에서 `▶`를 누르면 꽂고 바로 재생합니다.
- **범위**: 이번에도 화면 연출과 애니메이션만입니다. 데모 테이프 7개(무음)로 동작하고(`FEATURES.audio = false`), `android/` Kotlin 코드와 `window.NativePlayer`/`window.TapeNative` 브리지 계약, `localStorage` 키 `tapeDiary.labels.v1`(라벨 제목·스파인 색 편집, 설정 시트·케이스 모달)은 그대로 유지했습니다.

## 데모 테이프 7개 (첫 화면은 02 · 한숨 (Breathe))

| 번호 | 곡 | 아티스트 |
|---|---|---|
| 01 | The End Of The World | Skeeter Davis |
| 02 | 한숨 (Breathe) | 이하이 |
| 03 | Wink SELECTION | Wink |
| 04 | 여름밤 라디오 | 아날로그 스테레오 |
| 05 | 골목길 오후 | 테이프 다이어리 |
| 06 | 별빛 드라이브 | 88.7 FM |
| 07 | 첫눈 오는 날 | 겨울 산책 |

## 3차 (2026-12-20) — 참고 영상과 1:1 단일 화면

2차에서 위/아래 화면을 나누고 VU 미터·진행 막대·하단 버튼을 넣었던 것을 접고, 참고 영상(PocketCass, `ScreenRecording_12-20-2026 21-47-30`)과 똑같은 단일 상하 분할 화면(상단 44% 선반 + 하단 56% 다크 메탈 덱)으로 만들었던 버전입니다. 4차에서 화이트 덱으로 대체했습니다.

## 정한 것

- 음원 파일 하나 = 카세트 한 개. 스트리밍·다운로드 없음, A면/B면 뒤집기 없음.
- 분위기(4차): 시안 `IMG_1348` 기준의 밝은 화이트·실버 브러시드 알루미늄, 주황 도트 VFD, 화이트 아크릴 선반 위 투명 케이스.
- 화면 흐름 (4차)
  1. **단일 화면**: 위 덱 + 가운데 VFD + 아래 선반. 화면 전환 없음. 첫 화면은 시안처럼 02번 테이프가 꽂힌 상태.
  2. 선반에서 가운데 케이스를 위로 들거나 톡 탭 → 문 열림 → 테이프 상승 안착 → 문 닫힘·철컥.
  3. **재생/일시정지**(`▶`/백색광 `||`), **정지**(`□`), **되감기·빨리감기**(`◀◀`/`▶▶` 꾹 누르면 18배속, 짧게 탭하면 ±5초), **꺼내기**(`⏏` 또는 덱 창 스와이프).
  4. 릴 두 개가 감긴 양에 반비례해 회전, 진행률에 따라 왼쪽 팩이 줄고 오른쪽이 늘어남.
  5. 문 열림/닫힘·딸깍·모터·감기 기계음(Web Audio 합성), 케이스 열기 모달, 라벨 꾸미기(제목·8색, `tapeDiary.labels.v1` 저장).

## 구성

```
web/                 웹 UI 4차 결과물 (빌드 도구 없음 · index.html을 그대로 열어도 동작)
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

- 브라우저에서 열면 **데모 모드**로 동작합니다. 무음 데모 테이프 7개가 기본으로 있고, 4차에서도 애니메이션 확인용으로만 씁니다. 실제 음원 추가·재생(파일 선택기 `accept="audio/*"` · MediaStore · ExoPlayer)은 다음 차에 다시 붙입니다.
- 안드로이드 WebView에서는 `window.NativePlayer` 브리지가 있으면 네이티브 모드로 들어가는 입구가 그대로 남아 있습니다(4차에는 호출하지 않음 · 데모 모드로 동작).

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
3. 앱을 열면 시안과 같은 화면(02 · 한숨 (Breathe) 테이프가 꽂힌 화이트 실버 덱 + 아래 선반)이 뜹니다.
4. `▶`로 재생하고, `⏏`로 빼고, 선반을 밀거나 `〈` `〉`로 다른 곡을 고릅니다.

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

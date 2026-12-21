# 📼 테이프 다이어리

폰에 저장된 음원을, 카세트테이프를 덱에 꽂아 듣는 것처럼 재생하는 안드로이드 음악 앱입니다.

- **웹 미리보기 (6차)**: https://marvel090510-netizen.github.io/tape-diary/
- **APK 바로 받기 (6차 debug)**: https://marvel090510-netizen.github.io/tape-diary/apk/tape-diary-debug.apk (Android 7.0 이상)

## 6차 (2026-12-21) — 실기기 피드백 7가지 수정 + 요청 기능 통합

- **곡 바뀔 때 갈아끼는 모션**: 다음/이전 곡(상단 좌측 `〈` `〉`), 곡 끝 자동 다음 곡, 선반에서 다른 테이프 선택, 믹스테이프 수록곡 이동까지 모두 `문 열림 → 기존 테이프가 선반 쪽으로 빠짐 → 새 테이프가 선반에서 덱으로 상승 안착(서스펜션) → 문 닫힘` 공통 시퀀스(`performSwap`)로 재생됩니다.
- **상단으로 옮긴 설정 버튼**: 우상단 gear 버튼(34×32, z-index 32)으로 이동. VFD 양옆 원형 버튼은 지우고 VFD 패널을 272px → 320px로 넓혔습니다.
- **글자 깨짐 수정**: 웹은 자체 ID3v2.2/2.3/2.4·ID3v1 파서(`parseId3v2`)로 CP949/EUC-KR·UTF-8·UTF-16을 정확히 디코딩하고 라틴1 모지바케를 복원합니다(`fixMojibakeStr`). Android는 `Id3Tags.kt`로 MediaStore가 라틴1로 잘못 푼 태그를 원본 ID3에서 다시 읽습니다. 서로게이트/제어문자 정리, NFC 정규화, VFD 제목 자동 축소·마퀴로 글자 잘림도 없앴습니다.
- **백그라운드 재생(Android)**: `FOREGROUND_SERVICE_MEDIA_PLAYBACK` 권한 + Media3 `MediaSessionService` + `setWakeMode(WAKE_MODE_LOCAL)`, `onPause/onStop`에서 재생을 멈추지 않습니다. 서비스가 재생 중 60ms마다 레벨, 약 240ms마다 상태(position·trackId)를 브리지로 보내고 `onResume`에서 목록·상태를 다시 동기화합니다.
- **앨범아트 화질**: Android `TrackRepository`가 `MediaMetadataRetriever.embeddedPicture` 원본 → `loadThumbnail(1024px)` 순서로 뽑아 최대 1024px JPEG 88%로 보관하고, 첫 JSON에는 예산만큼만 싣고 나머지는 `NativePlayer.getArt(id)` 지연 로드. 웹은 원본 비율 유지 가운데 크롭(`preserveAspectRatio="xMidYMid slice"`) + 둥근 클립/그라데이션 마스킹.
- **패널 버그**: VFD 메타 줄을 flex 레이아웃(아티스트 가변폭 + 카운터·시간·EQ 고정폭)으로 바꿔 겹침 제거. 경과 시간은 웹 `Audio.currentTime`·데모 시계·네이티브 폴링+주기 state로 매 프레임 갱신.
- **나사 제거**: 덱·유리문·카세트 SVG의 모든 스크류 장식을 삭제.
- **테이프 삽입/꺼내기 다듬기**: 선반 케이스 중심 ↔ 덱 베이 사이를 잇는 상승/하강 궤도, 도어 열림·닫힘과 안착 바운스, Web Audio 기계음(문 열림·종이 슬라이드·철컥·문 닫힘·꺼내기·탐색) 강화.
- **버튼 소리**: PLAY/STOP/EJECT/REW/FF/POWER/상단 버튼 모두 저역 thock + 고역 찰칵의 묵직한 기계식 클릭음(Web Audio, WebView에서도 재생).
- **POWER OFF = 앱 종료**: Android는 `NativePlayer.exitApp()` → 재생 정지·`stopService`·`finishAndRemoveTask()`, 웹은 `window.close()` 시도 후 꺼진 화면 유지 + 안내.
- **케이스 속지·메모·스타일**: 선반/덱 테이프를 길게 누르면 케이스 모달. INDEX 종이 속지(제목·아티스트·시간·메모·날짜·가사 요약), 한 줄 메모·날짜 입력, 케이스 색 7종·라벨 스타일 5종을 테이프마다 저장(`tapeDiary.labels.v1`)하고 선반·덱에 반영.
- **가사**: 웹 ID3 USLT/내장 가사 + `.lrc` 파일 연결(localStorage), Android `getLyrics`(같은 폴더 .lrc → ID3 USLT). 케이스 속지에서 전체 가사·현재 줄 하이라이트, 재생 중 선반 위 가사 칩 표시.
- **믹스테이프(플레이리스트)**: 여러 곡을 1·2·3… 번호로 담은 테이프 생성·편집·삭제(localStorage). 라벨·표지·INDEX에 `1. 곡명` 목록, 재생 중 VFD 카운터 `01 / 03`, 속지·목록에서 번호 탭으로 바로 그 곡 재생, 상단 이전/다음 버튼·REW/FF로 수록곡 이동. Android는 `playQueue`로 ExoPlayer 대기열을 수록곡으로 묶습니다.
- **테이프 파일 공유(.tapediary)**: 제목·스타일·메모·날짜·번호 트랙·곡 메타·가사·커버·음원(base64)을 담은 JSON 번들. 웹은 다운로드/`navigator.share`, Android는 `NativePlayer.shareTape` → 내부 저장소에 파일 생성 후 `FileProvider` + `ACTION_SEND` 공유 시트. 가져오기는 `+`·설정에서 파일 선택(웹은 IndexedDB 복원, Android는 `tape_library/`에 음원 저장 후 재실행 유지) + `ACTION_VIEW`/`ACTION_SEND` 인텐트 필터로 카톡·파일 앱에서 바로 열기.
- **플레이리스트 테이프 파일로 저장(8차)**: 케이스 모달의 `테이프 파일 공유` 옆과 믹스테이프 편집 모달 하단에 `파일로 저장` 버튼. Android는 `NativePlayer.saveTape(specJson)` → `MediaStore.Downloads`의 `Download/` 폴더에 `{제목}.tapediary`로 바로 저장(같은 이름이 있으면 `{제목} (1).tapediary`), Android 9 이하·실패 시 `ACTION_CREATE_DOCUMENT` 저장 창으로 폴백, 결과는 `TapeNative.onTapeSaved(json)` → 토스트 `다운로드 폴더에 저장했어요 · {파일명}`. 웹은 공유 시트 없이 `<a download>`로 즉시 내려받기.
- **토글·부가 기능**: 랜덤 셔플, 한 곡 반복, 아날로그 테이프 히스(핑크 노이즈+58Hz 험+와우), 취침 타이머(10/15/30/60분 → 마지막 15초 볼륨 페이드 → 정지·전원 꺼짐; Android `setVolume`), 이어폰 끊김 자동 일시정지(`ACTION_AUDIO_BECOMING_NOISY` + ExoPlayer), 잠금화면·알림 MediaSession 컨트롤(이전/다음·재생/일시정지·앨범아트), REW/FF 18배속 릴 회전.

## 5차 (2026-12-21) — 실제 음원 넣기·재생 연결 · 재질 테마(SILVER / METAL)

4차의 화이트 실버 덱 화면·연출(실버 덱, 5버튼, 주황 도트 VFD, 화이트 선반, 케이스 7개, 삽입/꺼내기)은 그대로 두고, 진짜 음악을 넣어 듣는 부분과 다크 건메탈 테마를 붙였습니다.

- **웹(사파리·아이패드 포함) — 기기 파일로 음악 넣기**: 설정 → `기기에서 음악 추가` 또는 오른쪽 아래 작은 실버 버튼 `+ 음악 추가` → `<input type="file" accept="audio/*" multiple>`. 고른 파일마다 제목·아티스트·앨범·커버를 읽어(로컬 사본 `web/vendor/jsmediatags.min.js` v3.9.7 — ID3v1, ID3v2.2/2.3/2.4, MP4/M4A `covr`, FLAC `PICTURE`, 네트워크 없음) 덱 카세트 라벨·선반 표지·스파인에 앨범아트를 띄웁니다. 넣은 곡은 선반 맨 앞(새 케이스)에 추가되고, 데모 7곡은 뒤에 남습니다. 메타데이터가 없으면 파일명이 제목(아티스트는 `알 수 없는 아티스트`).
- **파일 보관 방식**: 고른 파일은 브라우저 메모리(Blob URL)에만 올라가고 어디에도 업로드하지 않습니다. **새로고침하면 사라지니** 설정 시트·추가 직후 토스트·README에 안내를 넣었습니다. (Android 앱은 기기의 MediaStore를 직접 읽어 다시 열어도 그대로 있습니다.)
- **실제 재생 (웹)**: `Audio` 객체 하나를 만들어 재사용하고(사파리·iOS 제스처 안에서 `play()`), Web Audio `AnalyserNode`를 붙여 VFD 이퀄라이저 18칸이 **실제 음량**에 따라 움직입니다. VFD 하단 오른쪽에 경과 시간(`m:ss`)이 흐르고, 릴 회전·테이프 팩·PLAY 백색광은 재생/일시정지/REW·FF에 연동됩니다. `▶ PLAY`(일시정지·이어듣기), `□ STOP`(처음으로), `◀◀ REW`/`▶▶ FF` (짧은 탭 ±5초, 홀드: **재생 중 FF는 2배속**, REW·정지 중 FF는 18배속 탐색), `⏏ EJECT`, 재생 중 선반 넘겨 곡 전환, 곡 끝나면 `ended`.
- **안드로이드 — 폰에 있는 음악 자동으로**: 앱을 열면 `READ_MEDIA_AUDIO`(Android 13+) / `READ_EXTERNAL_STORAGE`(12 이하)를 요청하고, 허용하면 MediaStore에서 곡 목록(제목·아티스트·앨범·길이·ID)을 읽어 WebView에 내려줍니다. 앨범아트는 `ContentResolver.loadThumbnail`(API 29+) → 실패 시 `MediaMetadataRetriever.embeddedPicture` 로 JPEG data URL을 만들어 `albumId`당 한 번만 전송(같은 앨범 곡은 JS가 공유). ExoPlayer(Media3)는 폰 음악 목록을 대기열로 쥐고 있어 **곡이 끝나면 다음 곡이 이어서** 재생되고, 덱·VFD·선반도 그 곡으로 따라옵니다. 레벨은 `LevelAudioProcessor`의 좌/우 RMS가 VFD 이퀄라이저로 흐릅니다. 폰 음악이 있을 때는 데모 7곡 대신 폰 음악이 선반에 바로 보입니다.
- **재질 테마 (SILVER 기본 · METAL)**: 설정 → `재질`의 `SILVER / METAL` 스위치(은은한 작은 세그먼트)로 한 번에 바꿉니다. 기본은 지금의 은색 알루미늄이고, `METAL`은 같은 구도·5버튼·도트 VFD·선반을 유지한 채 배경·패널·키캡·나사·선반만 다크 건메탈/브러시드 스틸로 바꾸고 VFD 주황 발광과 선반 반사를 더 또렷하게, `응답하라 1972` 각인을 밝은 은회색으로 토글합니다. `html[data-theme="metal"]` CSS 변수/오버라이드로 묶었고 선택은 `localStorage` 키 `tapeDiary.theme.v1`에 저장됩니다. 메탈에서도 음악 추가 버튼·재생 상태·설정 UI가 그대로 동작합니다.
- **검증**: 헤드리스 크로미움 390×844 터치 모드에서 실제 MP3(ID3v2.3/2.4)·M4A·FLAC·WAV(무태그) 파일을 넣어 메타데이터·커버·재생·시간 진행·이퀄라이저 반응·REW/FF·곡 전환·STOP·EJECT·테마 전환/저장을 확인했고, 360×640·1024×1366(아이패드) 은색/메탈 양쪽 레이아웃 넘침 0·콘솔 에러 0. 스크린샷은 `downloads/td5-*.png`. 안드로이드 실기기 테스트는 하지 못했고, 네이티브 브리지는 모의 `NativePlayer`로만 검증했습니다.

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
web/                 웹 UI 5차 결과물 (빌드 도구 없음 · index.html을 그대로 열어도 동작)
  index.html
  style.css
  app.js
  vendor/jsmediatags.min.js   메타데이터/커버 로컬 파서 (v3.9.7, BSD-3-Clause)
android/             안드로이드 껍데기 (Kotlin · Gradle Kotlin DSL · WebView + Media3 ExoPlayer)
  app/src/main/java/com/tape/diary/...
.github/workflows/
  pages.yml          web/ → GitHub Pages 자동 배포
  android.yml        debug APK 빌드 + artifact 업로드, 태그/수동 실행 시 Release 첨부
docs/                GitHub Pages 배포본 (web/ 미러 + docs/apk/tape-diary-debug.apk)
```

## 음원 재생과 안드로이드 브리지

- 브라우저에서 열면 무음 데모 테이프 7개가 기본으로 있고, `+ 음악 추가`로 기기 파일을 넣으면 그 곡들이 앞에 붙습니다(파일은 메모리 전용).
- 안드로이드 WebView에서는 `window.NativePlayer`가 있으면 네이티브 모드가 되어 데모 대신 폰의 MediaStore 음악을 불러오고 ExoPlayer로 재생합니다. 기존 브리지 계약을 그대로 지켰고, 목록 항목에 `albumId`·`art`(data URL)만 덧붙였습니다.

| 방향 | 이름 | 내용 |
|---|---|---|
| JS → Native | `requestPermission()` | 음원 접근 권한 요청 (`READ_MEDIA_AUDIO` / API 32 이하 `READ_EXTERNAL_STORAGE`) |
| JS → Native | `listTracks()` | MediaStore 음원 목록 JSON 문자열 (동기 · 초기화에서는 `onTracks` 콜백 경로를 씀) |
| JS → Native | `playTrack(id)` / `pause()` / `resume()` / `stop()` / `seekTo(ms)` | ExoPlayer 제어. `playTrack`은 폰 음악 전체를 대기열로 쥐어 곡 끝 → 다음 곡 |
| JS → Native | `getPosition()` / `getDuration()` / `isPlaying()` | 진행 상태(ms) |
| Native → JS | `window.TapeNative.onTracks(json)` | 권한 허용 후 음원 목록. 항목 `{id, title, artist, album, albumId, duration, art?}` — `art`는 앨범 첫 곡에만 `data:image/jpeg;base64,...` |
| Native → JS | `window.TapeNative.onState(json)` | 재생 상태 `{status, position, duration, trackId}` (`playing`/`paused`/`buffering`/`ended`/`stopped`) |
| Native → JS | `window.TapeNative.onLevel(l, r)` | 좌/우 음량 레벨(0~1) → VFD 이퀄라이저 |
| Native → JS | `window.TapeNative.onError(msg)` | 오류 메시지 |
| JS → Native | `saveTape(specJson)` | 플레이리스트 테이프를 `Download/` 폴더에 `.tapediary` 파일로 저장(Android 10+ MediaStore, 그 외/실패 시 `ACTION_CREATE_DOCUMENT` 폴백) |
| Native → JS | `window.TapeNative.onTapeSaved(json)` | 저장 결과 `{ok, fileName, location}` (`downloads`/`document`) 또는 `{ok:false, cancelled}` / `{ok:false, error}` |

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

- 안드로이드 실기기 설치·권한·MediaStore 목록·앨범아트·재생·다음 곡·알림 컨트롤·백그라운드 재생 실측 확인
- 웹에서 넣은 곡의 새로고침 유지(원하면 IndexedDB 보관) — 지금은 메모리 전용
- MediaStore 정렬 기준 선택(최근 추가순 / 이름순 / 폴더별)과 검색
- 잠금화면·알림창 모양 다듬기, 이어폰 버튼 동작 확인
- 앱 아이콘·스플래시·배포용 릴리스 키

/* ═══════════════════════════════════════════════════════════════════
   응답하라 1972 · 테이프 다이어리 4차 — 화이트 실버 카세트 덱 1:1
   (빌드 도구 없음 · index.html 을 그대로 열어도 동작)

   4차 범위: 시안(IMG_1348)과 1:1 화면 — 밝은 브러시드 알루미늄 패널,
   위쪽 가로형 덱(투명 유리문·DITTA CASS 카세트·5개 실버 키·주황 도트 VFD·POWER 스위치),
   아래쪽 화이트 아크릴 선반(세로 투명 케이스 7개).
   실제 음원 재생은 아직 데모 무음 모드(FEATURES.audio = false).
   window.NativePlayer / window.TapeNative 브리지 계약과 localStorage 키는 그대로 유지한다.
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const FEATURES = { audio: true };
  const THEME_KEY = 'tapeDiary.theme.v1';
  const SETTINGS_KEY = 'tapeDiary.settings.v1';
  const LYRICS_KEY = 'tapeDiary.lyrics.v1';
  const PLAYLIST_KEY = 'tapeDiary.playlists.v1';

  // 케이스 색 · 라벨 스타일 (테이프마다 저장)
  const CASE_STYLES = {
    clear:  { name: '클리어',      sw: 'linear-gradient(135deg,#ffffff,#dfe5ec 55%,#f7f9fb)' },
    cream:  { name: '크림',        sw: 'linear-gradient(135deg,#fff8e8,#efe2c4)' },
    black:  { name: '블랙',        sw: 'linear-gradient(135deg,#454b54,#111316)' },
    silver: { name: '실버',        sw: 'linear-gradient(135deg,#f6f8fa,#b6bec8)' },
    pink:   { name: '파스텔 핑크', sw: 'linear-gradient(135deg,#ffe7f0,#f6b9d2)' },
    mint:   { name: '파스텔 민트', sw: 'linear-gradient(135deg,#e3f7ed,#a4d9c0)' },
    sky:    { name: '파스텔 스카이', sw: 'linear-gradient(135deg,#e4f1ff,#a6c7ee)' }
  };
  const CASE_KEYS = Object.keys(CASE_STYLES);
  const LABEL_STYLES = {
    classic: { name: '클래식', sw: '#e0554a' },
    retro:   { name: '레트로', sw: '#e9d7ae' },
    sunset:  { name: '선셋',   sw: '#ff8a3c' },
    mono:    { name: '모노',   sw: '#26282c' },
    neon:    { name: '네온',   sw: '#c94ad8' }
  };
  const LABEL_STYLE_KEYS = Object.keys(LABEL_STYLES);

  // ──────────────────────────── 작은 도우미 ────────────────────────────
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const pad2 = n => String(n).padStart(2, '0');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const vib = ms => { try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(ms); } catch (e) {} };
  const finished = a => new Promise(res => {
    let done = false;
    const f = () => { if (done) return; done = true; res(); };
    try { if (a && a.finished && a.finished.then) a.finished.then(f, f); } catch (e) { f(); }
    setTimeout(f, 1500);
  });
  const reduceMotion = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

  function makeRng(seed) {
    let a = Math.floor(Math.abs(seed || 1) * 7919) % 233280;
    if (a <= 0) a = 1;
    return function () { a = (a * 9301 + 49297) % 233280; return a / 233280; };
  }
  function unitsOf(s) {
    let u = 0;
    for (const ch of String(s || '')) { const c = ch.codePointAt(0); u += c === 32 ? 0.34 : (c > 0x2E7F ? 1.0 : 0.57); }
    return u;
  }
  function fitFs(s, maxW, maxFs, minFs) { return Math.max(minFs || 8, Math.min(maxFs, maxW / Math.max(0.5, unitsOf(s)))); }

  // ──────────────────────────── 라벨 색 팔레트 (8색 · 저장 키 유지) ────────────────────────────
  const PALETTE = {
    coral:    { name: '레드',   band: '#e0554a', spine: '#f7e2dd', spineInk: '#7a2a24' },
    cream:    { name: '크림',   band: '#e9e1cf', spine: '#f6f1e2', spineInk: '#4a4335' },
    mustard:  { name: '골드',   band: '#e5b23a', spine: '#f6e9c9', spineInk: '#5a4516' },
    teal:     { name: '세이지', band: '#3aa597', spine: '#e0f0eb', spineInk: '#1f4f49' },
    lavender: { name: '라벤더', band: '#9a8cc4', spine: '#ece5f6', spineInk: '#423a66' },
    mint:     { name: '민트',   band: '#7dbb8c', spine: '#e4f2e7', spineInk: '#2d5638' },
    sky:      { name: '스카이', band: '#6ba0cc', spine: '#e3eef8', spineInk: '#25486a' },
    wine:     { name: '와인',   band: '#96404d', spine: '#f2e1e4', spineInk: '#5a2028' }
  };
  const PALETTE_KEYS = Object.keys(PALETTE);

  // ──────────────────────────── 데모 테이프 7개 (무음) ────────────────────────────
  // 02번(한숨 (Breathe) · 이하이)이 시안과 같은 첫 화면 곡.
  const DEMO_TRACKS = [
    { id: 'demo-1', title: 'The End Of The World', artist: 'Skeeter Davis', durationMs: 164000, art: 'endworld', spine: '#f4f1e6', spineInk: '#3f3c33', shelfProgress: 0.26, seed: 1.3 },
    { id: 'demo-2', title: '한숨 (Breathe)',        artist: '이하이',       durationMs: 216000, art: 'breathe',  spine: '#f0f1f1', spineInk: '#45474b', shelfProgress: 0.42, seed: 2.7 },
    { id: 'demo-3', title: 'Wink SELECTION',       artist: 'Wink',        durationMs: 198000, art: 'wink',     spine: '#f4e9e8', spineInk: '#5f3238', shelfProgress: 0.20, seed: 4.1 },
    { id: 'demo-4', title: '여름밤 라디오',         artist: '아날로그 스테레오', durationMs: 222000, art: 'summer', spine: '#e2efed', spineInk: '#1e4a4f', shelfProgress: 0.34, seed: 5.6 },
    { id: 'demo-5', title: '골목길 오후',           artist: '테이프 다이어리',   durationMs: 178000, art: 'alley',  spine: '#f6ead6', spineInk: '#5e4324', shelfProgress: 0.55, seed: 7.2 },
    { id: 'demo-6', title: '별빛 드라이브',         artist: '88.7 FM',     durationMs: 256000, art: 'drive',    spine: '#e6e1f5', spineInk: '#38316a', shelfProgress: 0.40, seed: 8.9 },
    { id: 'demo-7', title: '첫눈 오는 날',          artist: '겨울 산책',    durationMs: 201000, art: 'snow',     spine: '#e6f1f9', spineInk: '#2b4d6b', shelfProgress: 0.66, seed: 10.4 }
  ];
  const DEFAULT_SPINE = { spine: '#f0f1f1', spineInk: '#45474b' };

  // ──────────────────────────── 저장소 (라벨 · 키 고정) ────────────────────────────
  const LS_KEY = 'tapeDiary.labels.v1';
  let labelStore = {};
  try { labelStore = JSON.parse(localStorage.getItem(LS_KEY) || '{}') || {}; } catch (e) { labelStore = {}; }
  function saveLabels() { try { localStorage.setItem(LS_KEY, JSON.stringify(labelStore)); } catch (e) {} }
  function labelOf(track) {
    if (!track) return { title: '', artist: '', color: null, memo: '', date: '', caseStyle: 'clear', labelStyle: 'classic' };
    const o = labelStore[track.id] || {};
    const title = (typeof o.title === 'string' && o.title.trim()) ? o.title.trim() : (track.title || '');
    const color = (o.color && PALETTE[o.color]) ? o.color : (track.color && PALETTE[track.color] ? track.color : null);
    const memo = typeof o.memo === 'string' ? o.memo.trim() : (track.memo || '');
    const date = typeof o.date === 'string' ? o.date.trim() : (track.date || '');
    const caseStyle = (o.caseStyle && CASE_STYLES[o.caseStyle]) ? o.caseStyle : (track.caseStyle && CASE_STYLES[track.caseStyle] ? track.caseStyle : 'clear');
    const labelStyle = (o.labelStyle && LABEL_STYLES[o.labelStyle]) ? o.labelStyle : (track.labelStyle && LABEL_STYLES[track.labelStyle] ? track.labelStyle : 'classic');
    return { title, color, memo, date, caseStyle, labelStyle, artist: track.artist || '' };
  }
  function spineOf(track) {
    if (!track) return { bg: DEFAULT_SPINE.spine, ink: DEFAULT_SPINE.spineInk, custom: false };
    const o = labelStore[track.id] || {};
    const ck = (o.color && PALETTE[o.color]) ? o.color : (track.color && PALETTE[track.color] ? track.color : null);
    if (ck) {
      const p = PALETTE[ck];
      return { bg: p.spine, ink: p.spineInk, custom: true };
    }
    return { bg: track.spine || DEFAULT_SPINE.spine, ink: track.spineInk || DEFAULT_SPINE.spineInk, custom: false };
  }
  function setLabelField(id, key, value) {
    if (!id) return;
    const cur = labelStore[id] || {};
    const v = typeof value === 'string' ? value : '';
    if (v.trim()) cur[key] = v; else delete cur[key];
    labelStore[id] = cur;
    saveLabels();
  }

  // ──────────────────────────── 상태 ────────────────────────────
  const state = {
    tracks: [],
    baseTracks: [],
    userTracks: [],
    demoTracks: [],
    playlists: [],
    lyrics: {},
    settings: { hiss: false, shuffle: false, repeatOne: false, sleepMin: 0 },
    sleep: { endsAt: 0, min: 0, vol: 1, lastNote: '' },
    phase: 'idle',            // idle | inserting | ejecting | switching
    power: true,
    settingsOpen: false,
    native: false,
    nativeLevel: null,
    importing: false,
    theme: 'silver',
    deck: { loaded: false, idx: 1, subIdx: 0, status: 'stopped', position: 0, duration: 0, angleL: 0, angleR: 0, seed: 1.7, els: null, nativeStarted: null },
    modalId: null,
    caseIdx: -1,
    plEditId: null,
    plSel: [],
    plColor: 'lavender',
    plStyle: 'classic',
    plCover: null
  };

  // 저장된 설정 · 가사 · 플레이리스트 불러오기
  try { const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') || {}; Object.assign(state.settings, { hiss: !!s.hiss, shuffle: !!s.shuffle, repeatOne: !!s.repeatOne, sleepMin: Number(s.sleepMin) || 0 }); } catch (e) {}
  try { state.lyrics = JSON.parse(localStorage.getItem(LYRICS_KEY) || '{}') || {}; } catch (e) { state.lyrics = {}; }
  try { const pl = JSON.parse(localStorage.getItem(PLAYLIST_KEY) || '[]'); if (Array.isArray(pl)) state.playlists = pl.filter(x => x && x.id && Array.isArray(x.trackIds)); } catch (e) { state.playlists = []; }
  state.settings.sleepMin = 0;
  function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ hiss: !!state.settings.hiss, shuffle: !!state.settings.shuffle, repeatOne: !!state.settings.repeatOne })); } catch (e) {} }
  function saveLyricsStore() { try { localStorage.setItem(LYRICS_KEY, JSON.stringify(state.lyrics)); } catch (e) {} }
  function savePlaylists() {
    try {
      const clean = state.playlists.map(p => ({ id: p.id, title: p.title, artist: p.artist || '믹스테이프', trackIds: p.trackIds || [], color: p.color || null, caseStyle: p.caseStyle || 'clear', labelStyle: p.labelStyle || 'classic', memo: p.memo || '', date: p.date || '', seed: p.seed || 3.3, spine: p.spine, spineInk: p.spineInk, coverUrl: p.coverUrl || null }));
      localStorage.setItem(PLAYLIST_KEY, JSON.stringify(clean));
    } catch (e) {}
  }

  // ──────────────────────────── 네이티브 브리지 (계약 유지) ────────────────────────────
  const nativePlayer = (typeof window.NativePlayer !== 'undefined' && window.NativePlayer) ? window.NativePlayer : null;
  state.native = !!nativePlayer;
  try { document.documentElement.classList.toggle('native-app', state.native); } catch (e) {}

  window.TapeNative = {
    onTracks(json) { try { applyNativeTracks(JSON.parse(json)); } catch (e) { console.warn('tracks parse', e); } },
    onState(json) { try { onNativeState(JSON.parse(json)); } catch (e) {} },
    onLevel(l, r) { state.nativeLevel = { l: clamp(Number(l) || 0, 0, 1), r: clamp(Number(r) || 0, 0, 1), t: performance.now() }; },
    onError(msg) { toast('재생 오류: ' + msg); },
    onAppResume() { try { syncFromNative(); } catch (e) {} },
    onTapeSaved(payload) {
      try {
        const obj = typeof payload === 'string' ? JSON.parse(payload) : payload;
        if (obj && obj.ok) {
          const fname = obj.fileName || '테이프.tapediary';
          toast((obj.location === 'downloads' ? '다운로드 폴더에 저장했어요 · ' : '파일에 저장했어요 · ') + fname);
        } else if (obj && obj.cancelled) {
          // 사용자가 저장 창을 닫음 — 조용히 넘어간다
        } else {
          toast('테이프 파일을 저장하지 못했어요');
        }
      } catch (e) { toast('테이프 파일을 저장하지 못했어요'); }
    },
    onExternalTape(payload) {
      try {
        const obj = typeof payload === 'string' ? JSON.parse(payload) : payload;
        if (obj && obj.playlist) {
          // Kotlin이 파일을 이미 내부 저장소에 가져온 결과
          try { if (nativePlayer && typeof nativePlayer.listTracks === 'function') applyNativeTracks(JSON.parse(nativePlayer.listTracks())); } catch (e) {}
          addImportedPlaylist(obj.playlist);
          return;
        }
        importTapeData(parseTapeBundle(obj));
      } catch (e) { toast('테이프 파일을 읽을 수 없어요'); }
    }
  };
  function syncFromNative() {
    if (!state.native || !nativePlayer) return;
    try {
      if (typeof nativePlayer.getState === 'function') {
        const raw = nativePlayer.getState();
        if (raw && raw !== '{}') onNativeState(JSON.parse(raw));
      }
    } catch (e) {}
  }

  // ──────────────────────────── Web Audio 합성 기계음 ────────────────────────────
  const sfx = (function () {
    let ctx = null, master = null, motor = null, wind = null;
    let nativePlayback = false;
    let idleSuspendTimer = 0;
    let resumePending = false;

    function hasContinuous() { return !!(hiss || motor || wind); }
    function clearIdleSuspend() {
      if (idleSuspendTimer) { clearTimeout(idleSuspendTimer); idleSuspendTimer = 0; }
    }
    function resumeCtx(c) {
      if (!c || c.state !== 'suspended' || resumePending) return;
      resumePending = true;
      try {
        const p = c.resume();
        const done = () => { resumePending = false; };
        if (p && p.then) p.then(done, done); else done();
      } catch (e) { resumePending = false; }
    }
    function suspendIfIdle() {
      if (!state.native || hasContinuous()) return;
      const c = ctx; if (!c) return;
      // state가 아직 'suspended'로 보여도 직전 resume()이 비동기로 끝나는 중일 수 있어
      // 상태와 무관하게 suspend()를 걸어 둔다.
      resumePending = false;
      try {
        const p = c.suspend();
        if (p && p.catch) p.catch(() => {});
      } catch (e) {}
    }
    function scheduleIdleSuspend(delay) {
      if (!state.native) return;
      clearIdleSuspend();
      const ms = delay == null ? 900 : delay;
      idleSuspendTimer = setTimeout(() => {
        idleSuspendTimer = 0;
        if (!hasContinuous()) suspendIfIdle();
      }, ms);
    }

    // 안드로이드 앱에서는 ExoPlayer가 실제 음악을 재생한다.
    // 재생 중 WebView AudioContext가 모터·노이즈·클릭을 울리면 오디오 포커스와
    // 블루투스 A2DP 출력을 건드려 음질·끊김에 영향을 주므로, 재생 중에는
    // 히스를 켠 경우를 빼고 Web Audio를 깨우지 않고 즉시 suspend 상태로 둔다.
    function ensure(force) {
      if (state.native && nativePlayback && !force) return null;
      if (ctx) {
        if (state.native && !nativePlayback) {
          resumeCtx(ctx);
          if (!hiss) scheduleIdleSuspend();
        }
        return ctx;
      }
      try { if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return null; } catch (e) {}
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        master = ctx.createGain(); master.gain.value = 0.85; master.connect(ctx.destination);
      } catch (e) { ctx = null; master = null; }
      if (ctx && state.native && !nativePlayback) scheduleIdleSuspend();
      return ctx;
    }
    function unlock() {
      if (state.native && nativePlayback) return;
      const c = ensure(); resumeCtx(c);
      if (state.native && c) scheduleIdleSuspend();
    }
    function setNativePlayback(on) {
      on = !!on;
      if (!state.native) { nativePlayback = false; return; }
      if (nativePlayback === on) return;
      nativePlayback = on;
      if (on) {
        // ExoPlayer 재생 시작: WebView 쪽 연속 발진기·노이즈를 즉시 내린다
        if (wind) {
          const w = wind; wind = null; clearInterval(w.tickTimer);
          try { w.o.stop(); w.lfo.stop(); w.hiss.stop(); } catch (e) {}
        }
        if (motor) {
          const m = motor; motor = null;
          try { m.o.stop(); m.lfo.stop(); m.hiss.stop(); } catch (e) {}
        }
        clearIdleSuspend();
        if (!hiss) {
          suspendIfIdle();
          // 같은 탭에서 막 시작된 resume()이 뒤늦게 풀리는 경우까지 한 번 더 막는다
          setTimeout(() => { if (nativePlayback && !hasContinuous()) suspendIfIdle(); }, 70);
        }
      } else {
        scheduleIdleSuspend(900);
      }
    }
    function env(g, t0, a, peak, d, end) {
      try {
        g.gain.cancelScheduledValues(t0);
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t0 + a);
        g.gain.exponentialRampToValueAtTime(Math.max(end || 0.0001, 0.0001), t0 + a + d);
      } catch (e) {}
    }
    function noiseBuf(c, dur) {
      const len = Math.max(1, Math.floor(c.sampleRate * dur));
      const buf = c.createBuffer(1, len, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      return buf;
    }
    function click(strength) {
      const c = ensure(); if (!c) return;
      const s = strength || 1, t = c.currentTime;
      try {
        // 1) 묵적한 바디(thock): 낮은 사인이 빠르게 가라앉는다
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(172 + 24 * s, t);
        o.frequency.exponentialRampToValueAtTime(50, t + 0.075);
        env(g, t, 0.002, 0.36 * s, 0.115);
        o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.17);
        // 2) 플라스틱 스위치 킥
        const o2 = c.createOscillator(), g2 = c.createGain();
        o2.type = 'triangle';
        o2.frequency.setValueAtTime(430, t);
        o2.frequency.exponentialRampToValueAtTime(175, t + 0.022);
        env(g2, t, 0.001, 0.17 * s, 0.032);
        o2.connect(g2); g2.connect(master); o2.start(t); o2.stop(t + 0.055);
        // 3) 쨝캾하는 고역 찰칵
        const n = c.createBufferSource(); n.buffer = noiseBuf(c, 0.035);
        const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2450; f.Q.value = 0.95;
        const ng = c.createGain(); env(ng, t, 0.001, 0.24 * s, 0.03);
        n.connect(f); f.connect(ng); ng.connect(master); n.start(t);
        const n2 = c.createBufferSource(); n2.buffer = noiseBuf(c, 0.02);
        const f2 = c.createBiquadFilter(); f2.type = 'highpass'; f2.frequency.value = 3900;
        const ng2 = c.createGain(); env(ng2, t + 0.004, 0.001, 0.11 * s, 0.016);
        n2.connect(f2); f2.connect(ng2); ng2.connect(master); n2.start(t + 0.004);
      } catch (e) {}
    }
    function clunk() {
      const c = ensure(); if (!c) return;
      const t = c.currentTime;
      try {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(148, t);
        o.frequency.exponentialRampToValueAtTime(44, t + 0.13);
        env(g, t, 0.004, 0.58, 0.19);
        o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.27);
        click(1.2);
        const n = c.createBufferSource(); n.buffer = noiseBuf(c, 0.08);
        const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 880; f.Q.value = 0.8;
        const ng = c.createGain(); env(ng, t + 0.045, 0.003, 0.26, 0.07);
        n.connect(f); f.connect(ng); ng.connect(master); n.start(t + 0.045);
      } catch (e) {}
    }
    // 아날로그 테이프 히스 (핑크 노이즈 + 58Hz 험 + 아주 느린 와우·플러터)
    let hiss = null;
    function setHiss(on, vol) {
      vol = vol == null ? 1 : vol;
      // 설정의 테이프 히스가 꺼져 있으면 어떤 경우에도 히스 노이즈를 켜지 않는다
      if (on && !state.settings.hiss) on = false;
      if (!on && !hiss) {
        if (state.native) scheduleIdleSuspend(nativePlayback ? 80 : 400);
        return;
      }
      const c = ensure(true); if (!c) return;
      if (on) { resumeCtx(c); clearIdleSuspend(); }
      if (on && !hiss) {
        try {
          const t = c.currentTime;
          const len = Math.floor(c.sampleRate * 2.4);
          const buf = c.createBuffer(1, len, c.sampleRate);
          const d = buf.getChannelData(0);
          let b0 = 0, b1 = 0, b2 = 0;
          for (let i = 0; i < len; i++) {
            const w = Math.random() * 2 - 1;
            b0 = 0.99765 * b0 + w * 0.0990460; b1 = 0.96300 * b1 + w * 0.2965164; b2 = 0.57000 * b2 + w * 1.0526913;
            d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.22;
          }
          for (let i = 0; i < 1600; i++) { const k = i / 1600; d[i] *= k; d[len - 1 - i] *= k; }
          const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
          const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200; lp.Q.value = 0.4;
          const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 420;
          const g = c.createGain(); g.gain.value = 0.0001;
          src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(c.destination);
          const hum = c.createOscillator(); hum.type = 'sine'; hum.frequency.value = 58;
          const hg = c.createGain(); hg.gain.value = 0.0001;
          hum.connect(hg); hg.connect(g);
          const lfo = c.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.55;
          const lg = c.createGain(); lg.gain.value = 0.0009;
          lfo.connect(lg); lg.connect(g.gain);
          src.start(t); hum.start(t); lfo.start(t);
          g.gain.exponentialRampToValueAtTime(Math.max(0.0002, 0.068 * vol), t + 0.35);
          hg.gain.linearRampToValueAtTime(0.014 * vol, t + 0.35);
          hiss = { src, hum, lfo, g, hg, vol };
        } catch (e) {}
      } else if (on && hiss) {
        hiss.vol = vol;
        try {
          const t = c.currentTime;
          hiss.g.gain.cancelScheduledValues(t); hiss.g.gain.setTargetAtTime(Math.max(0.0002, 0.068 * vol), t, 0.1);
          hiss.hg.gain.setTargetAtTime(0.014 * vol, t, 0.1);
        } catch (e) {}
      } else if (!on && hiss) {
        const h = hiss; hiss = null;
        try {
          const t = c.currentTime;
          h.g.gain.cancelScheduledValues(t); h.g.gain.setValueAtTime(Math.max(0.0002, h.g.gain.value), t); h.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
          setTimeout(() => {
            try { h.src.stop(); h.hum.stop(); h.lfo.stop(); } catch (e) {}
            if (state.native) {
              if (nativePlayback) suspendIfIdle(); else scheduleIdleSuspend(700);
            }
          }, 430);
        } catch (e) {}
      } else if (!on && state.native) {
        scheduleIdleSuspend(nativePlayback ? 80 : 700);
      }
    }
    function isHissOn() { return !!hiss; }
    function eject() {
      clunk();
      const c = ensure(); if (!c) return;
      try {
        const t = c.currentTime + 0.13;
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(240, t);
        o.frequency.exponentialRampToValueAtTime(430, t + 0.13);
        env(g, t, 0.004, 0.13, 0.15);
        o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.3);
      } catch (e) {}
    }
    function doorOpen() {
      const c = ensure(); if (!c) return;
      try {
        const t = c.currentTime;
        click(0.9);
        const n = c.createBufferSource(); n.buffer = noiseBuf(c, 0.5);
        const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
        f.frequency.setValueAtTime(1700, t); f.frequency.exponentialRampToValueAtTime(420, t + 0.34);
        const g = c.createGain(); env(g, t, 0.03, 0.12, 0.36);
        n.connect(f); f.connect(g); g.connect(master); n.start(t);
        const o = c.createOscillator(), og = c.createGain(); o.type = 'sine';
        o.frequency.setValueAtTime(140, t + 0.30); o.frequency.exponentialRampToValueAtTime(58, t + 0.42);
        env(og, t + 0.30, 0.004, 0.22, 0.14);
        o.connect(og); og.connect(master); o.start(t + 0.30); o.stop(t + 0.5);
      } catch (e) {}
    }
    function doorClose() {
      const c = ensure(); if (!c) return;
      try {
        const t = c.currentTime;
        const n = c.createBufferSource(); n.buffer = noiseBuf(c, 0.25);
        const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.4;
        f.frequency.setValueAtTime(520, t); f.frequency.exponentialRampToValueAtTime(1900, t + 0.16);
        const g = c.createGain(); env(g, t, 0.05, 0.07, 0.18);
        n.connect(f); f.connect(g); g.connect(master); n.start(t);
        const t2 = t + 0.17;
        const o = c.createOscillator(), og = c.createGain(); o.type = 'sine';
        o.frequency.setValueAtTime(150, t2); o.frequency.exponentialRampToValueAtTime(46, t2 + 0.13);
        env(og, t2, 0.003, 0.5, 0.18);
        o.connect(og); og.connect(master); o.start(t2); o.stop(t2 + 0.3);
        click(1.2);
        [0, 0.055].forEach((d, i) => {
          const n2 = c.createBufferSource(); n2.buffer = noiseBuf(c, 0.03);
          const f2 = c.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.value = i ? 3200 : 2500; f2.Q.value = 2.2;
          const g2 = c.createGain(); env(g2, t2 + 0.05 + d, 0.002, 0.14 - i * 0.05, 0.03);
          n2.connect(f2); f2.connect(g2); g2.connect(master); n2.start(t2 + 0.05 + d);
        });
      } catch (e) {}
    }
    function paperSlide() {
      const c = ensure(); if (!c) return;
      try {
        const t = c.currentTime;
        const n = c.createBufferSource(); n.buffer = noiseBuf(c, 0.42);
        const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.9;
        f.frequency.setValueAtTime(700, t); f.frequency.exponentialRampToValueAtTime(2300, t + 0.22); f.frequency.exponentialRampToValueAtTime(1100, t + 0.38);
        const g = c.createGain(); env(g, t, 0.05, 0.075, 0.32);
        n.connect(f); f.connect(g); g.connect(master); n.start(t);
      } catch (e) {}
    }
    function setMotor(on) {
      // 카세트 모터 합성음(웅—)은 사용하지 않는다. 네이티브·웹 모두 완전 무음.
      // (설정과 무관하게 재생 중 모터 발진기/LFO/노이즈가 절대 켜지지 않는다)
      return;
    }
    function windStart(dir) {
      // 테이프 히스 설정이 꺼져 있으면 감기/빨리감기 중에도 연속 발진·노이즈를 만들지 않는다
      if (!state.settings.hiss) return;
      const c = ensure(); if (!c) return;
      windStop(true);
      try {
        const t = c.currentTime;
        const o = c.createOscillator(); o.type = 'sawtooth';
        o.frequency.setValueAtTime(dir === 'ff' ? 84 : 68, t);
        o.frequency.linearRampToValueAtTime(dir === 'ff' ? 120 : 60, t + 0.5);
        const f = c.createBiquadFilter(); f.type = 'bandpass';
        f.frequency.setValueAtTime(420, t); f.frequency.linearRampToValueAtTime(780, t + 0.35); f.Q.value = 1.5;
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + 0.09);
        o.connect(f); f.connect(g); g.connect(master); o.start(t);
        const lfo = c.createOscillator(); lfo.type = 'square'; lfo.frequency.value = dir === 'ff' ? 23 : 19;
        const lg = c.createGain(); lg.gain.value = 11;
        lfo.connect(lg); lg.connect(o.frequency); lfo.start();
        const hiss = c.createBufferSource(); hiss.buffer = noiseBuf(c, 0.4); hiss.loop = true;
        const hf = c.createBiquadFilter(); hf.type = 'highpass'; hf.frequency.value = 3600;
        const hg = c.createGain(); hg.gain.setValueAtTime(0.0001, t); hg.gain.exponentialRampToValueAtTime(0.022, t + 0.1);
        hiss.connect(hf); hf.connect(hg); hg.connect(master); hiss.start();
        const tickTimer = setInterval(() => { if (ctx) click(0.3 + Math.random() * 0.15); }, dir === 'ff' ? 85 : 105);
        wind = { o, g, lfo, lg, hiss, hg, tickTimer };
      } catch (e) {}
    }
    function windStop(silent) {
      if (!wind) return;
      const w = wind; wind = null;
      clearInterval(w.tickTimer);
      const c = ctx; if (!c) return;
      try {
        const t = c.currentTime;
        w.g.gain.cancelScheduledValues(t); w.g.gain.setValueAtTime(Math.max(0.0001, w.g.gain.value), t);
        w.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
        w.hg.gain.cancelScheduledValues(t); w.hg.gain.setValueAtTime(Math.max(0.0001, w.hg.gain.value), t);
        w.hg.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      } catch (e) {}
      setTimeout(() => { try { w.o.stop(); w.lfo.stop(); w.hiss.stop(); } catch (e) {} }, 150);
      if (!silent) click(0.75);
      if (state.native) scheduleIdleSuspend(700);
    }
    function caseOpen() {
      const c = ensure(); if (!c) return;
      click(0.65);
      try {
        const t = c.currentTime;
        const n = c.createBufferSource(); n.buffer = noiseBuf(c, 0.3);
        const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2.4;
        f.frequency.setValueAtTime(680, t); f.frequency.exponentialRampToValueAtTime(1700, t + 0.2);
        const g = c.createGain(); env(g, t, 0.02, 0.1, 0.22);
        n.connect(f); f.connect(g); g.connect(master); n.start(t);
        const o = c.createOscillator(); o.type = 'triangle';
        o.frequency.setValueAtTime(410, t + 0.05); o.frequency.exponentialRampToValueAtTime(650, t + 0.17);
        const og = c.createGain(); env(og, t + 0.05, 0.02, 0.05, 0.13);
        o.connect(og); og.connect(master); o.start(t + 0.05); o.stop(t + 0.28);
      } catch (e) {}
    }
    function caseClose() {
      click(0.85);
      const c = ensure(); if (!c) return;
      try {
        const t = c.currentTime;
        const o = c.createOscillator(), g = c.createGain(); o.type = 'sine';
        o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(68, t + 0.06);
        env(g, t, 0.002, 0.18, 0.07);
        o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.13);
      } catch (e) {}
    }
    return { unlock, click, clunk, eject, doorOpen, doorClose, paperSlide, setMotor, windStart, windStop, caseOpen, caseClose, setHiss, isHissOn, setNativePlayback, suspendIfIdle, get ctx() { return ensure(); }, get ctxState() { return ctx ? ctx.state : 'none'; } };
  })();

  // ──────────────────────────── 실제 음원 재생 엔진 (Audio 1개 재사용 + AnalyserNode) ────────────────────────────
  // 사파리·iOS는 사용자 제스처 안에서 play()가 불려야 하므로 재생 버튼 클릭 흐름에서 바로 호출한다.
  const audioEngine = (function () {
    let el = null, ctx = null, node = null, analyser = null, buf = null, connected = false, currentId = null;
    function getEl() {
      if (el) return el;
      el = new Audio();
      el.preload = 'auto';
      try { el.setAttribute('playsinline', ''); } catch (e) {}
      el.addEventListener('ended', () => { if (currentId) onAudioEnded(); });
      el.addEventListener('error', () => { if (currentId) toast('이 음원은 재생할 수 없어요'); });
      return el;
    }
    function connect() {
      const c = sfx.ctx;
      if (c && c.state === 'suspended') { try { c.resume().catch(() => {}); } catch (e) {} }
      if (connected || !c) return connected;
      try {
        const a = getEl();
        node = c.createMediaElementSource(a);
        analyser = c.createAnalyser();
        analyser.fftSize = 512;
        analyser.smoothingTimeConstant = 0.72;
        node.connect(analyser);
        analyser.connect(c.destination);
        buf = new Uint8Array(analyser.fftSize);
        ctx = c; connected = true;
      } catch (e) { connected = false; analyser = null; }
      return connected;
    }
    function prepare(track) {
      const a = getEl();
      if (currentId !== track.id) {
        currentId = track.id;
        try { a.pause(); } catch (e) {}
        a.src = track.url;
        try { a.load(); } catch (e) {}
      }
      return a;
    }
    function playTrack(track, startSec) {
      const fresh = currentId !== track.id;
      const a = prepare(track);
      const target = Math.max(0, Number(startSec) || 0);
      try {
        if (!a.src) a.src = track.url;
        if (!fresh) {
          if (target > 0.05) a.currentTime = target;
          else if (a.ended || (a.currentTime || 0) > 0.05) a.currentTime = 0;
        }
      } catch (e) {}
      try { a.playbackRate = 1; } catch (e) {}
      return a.play();
    }
    function play() { const a = getEl(); if (!a.src) return null; return a.play(); }
    function pause() { if (el) { try { el.pause(); } catch (e) {} } }
    function stop() { if (!el) return; try { el.pause(); el.currentTime = 0; } catch (e) {} }
    function setVolume(v) { if (!el) return; try { el.volume = clamp(Number(v), 0, 1); } catch (e) {} }
    function clear() { currentId = null; if (el) { try { el.pause(); el.removeAttribute('src'); el.load(); } catch (e) {} } }
    function seek(sec) { if (!el) return; try { el.currentTime = Math.max(0, sec); } catch (e) {} }
    function setRate(r) { if (!el) return; try { el.playbackRate = r; } catch (e) {} }
    function currentTime() { return el && isFinite(el.currentTime) ? el.currentTime : 0; }
    function duration() { return el && isFinite(el.duration) && el.duration > 0 ? el.duration : 0; }
    function ended() { return !!(el && el.ended); }
    function level() {
      if (!connected || !analyser || !buf) return null;
      try {
        analyser.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) { const v = (buf[i] - 128) / 128; sum += v * v; }
        return clamp(Math.sqrt(sum / buf.length) * 3.4, 0, 1);
      } catch (e) { return null; }
    }
    return { getEl, connect, prepare, playTrack, play, pause, stop, clear, seek, setRate, setVolume, currentTime, duration, ended, level, isConnected: () => connected, get currentId() { return currentId; } };
  })();

  // ──────────────────────────── 사용자 음원 커버 이미지 아트워크 ────────────────────────────
  function imgArt(url, c) {
    const { w, h, uid, mode } = c;
    // 따옴표·괄호·공백 등이 URL을 깨뜨리지 않도록 이스케이프
    const safe = String(url).replace(/"/g, '%22').replace(/'/g, '%27').replace(/</g, '%3C').replace(/>/g, '%3E');
    let o = '';
    if (mode === 'tape') {
      // 테이프 라벨: 앨범아트를 비율 유지·가운데 크롭(xMidYMid slice)으로 꽉 채우고,
      // 둥근 모서리 클립 + 위아래 그라데이션으로 각인 글자와 제목이 자연스럽게 얹히게 한다.
      o += `<defs>
        <clipPath id="${uid}ic"><rect x="8" y="8" width="${w - 16}" height="${h - 16}" rx="24"/></clipPath>
        <linearGradient id="${uid}top" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".46"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
        <linearGradient id="${uid}sc" x1="0" y1="0" x2="0" y2="1"><stop offset=".42" stop-color="#000" stop-opacity="0"/><stop offset=".68" stop-color="#000" stop-opacity=".34"/><stop offset="1" stop-color="#000" stop-opacity=".76"/></linearGradient>
      </defs>`;
      o += `<g clip-path="url(#${uid}ic)">`;
      o += `<rect x="0" y="0" width="${w}" height="${h}" fill="#1b1d22"/>`;
      o += `<image href="${safe}" x="8" y="8" width="${w - 16}" height="${h - 16}" preserveAspectRatio="xMidYMid slice"/>`;
      o += `<rect x="8" y="8" width="${w - 16}" height="${Math.round(h * 0.20)}" fill="url(#${uid}top)"/>`;
      o += `<rect x="8" y="${Math.round(h * 0.42)}" width="${w - 16}" height="${Math.round(h * 0.58) - 8}" fill="url(#${uid}sc)"/>`;
      o += `</g>`;
      o += `<rect x="9.5" y="9.5" width="${w - 19}" height="${h - 19}" rx="23" fill="none" stroke="rgba(255,255,255,.34)" stroke-width="3"/>`;
      return o;
    }
    // 케이스 표지(280×430): 비율 유지·가운데 크롭 + 둥근 마스킹 + 얇은 안쪽 프레임
    o += `<defs><clipPath id="${uid}ic"><rect x="0" y="0" width="${w}" height="${h}" rx="10"/></clipPath></defs>`;
    o += `<g clip-path="url(#${uid}ic)">`;
    o += `<rect x="0" y="0" width="${w}" height="${h}" fill="#15181d"/>`;
    o += `<image href="${safe}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice"/>`;
    o += `<rect x="0" y="${Math.round(h * 0.70)}" width="${w}" height="${Math.round(h * 0.30)}" fill="url(#${uid}sc)"/>`;
    o += `</g>`;
    o += `<rect x="0.75" y="0.75" width="${w - 1.5}" height="${h - 1.5}" rx="10" fill="none" stroke="rgba(255,255,255,.30)" stroke-width="1.5"/>`;
    return o;
  }

  // ════════════════════════════════════════════════════════════════════
  //  SVG 아트워크 — 트랙별 고유 일러스트 (세로 케이스 표지 280×430 / 가로 테이프 1000×574)
  // ════════════════════════════════════════════════════════════════════
  let uidSeq = 0;

  function svgCity(rnd, x0, y0, w, h, u, pal, maxBuild) {
    let o = `<rect x="${x0}" y="${y0}" width="${w}" height="${h}" fill="${pal.bg}"/>`;
    let x = x0, guard = 0;
    const limit = maxBuild || 90;
    while (x < x0 + w - 1 && guard++ < limit) {
      const bw = u * (1.7 + Math.floor(rnd() * 3) * 0.85);
      const bw2 = Math.min(bw, x0 + w - x);
      const bh = h * (0.28 + rnd() * 0.64);
      const col = pal.bld[Math.floor(rnd() * pal.bld.length)];
      const by = y0 + h - bh;
      o += `<rect x="${x.toFixed(1)}" y="${by.toFixed(1)}" width="${bw2.toFixed(1)}" height="${bh.toFixed(1)}" fill="${col}" opacity="${(0.8 + rnd() * 0.2).toFixed(2)}"/>`;
      const wc = pal.win[Math.floor(rnd() * pal.win.length)];
      for (let wy = by + u * 0.6; wy < y0 + h - u * 0.6; wy += u * 1.35) {
        for (let wx = x + u * 0.4; wx < x + bw2 - u * 0.5; wx += u * 1.15) {
          if (rnd() < 0.62) o += `<rect x="${wx.toFixed(1)}" y="${wy.toFixed(1)}" width="${(u * 0.5).toFixed(1)}" height="${(u * 0.5).toFixed(1)}" fill="${wc}" opacity="${(0.5 + rnd() * 0.5).toFixed(2)}"/>`;
        }
      }
      x += bw2 + (rnd() < 0.22 ? u * 0.8 : 0);
    }
    return o;
  }
  function svgConfetti(rnd, x0, y0, x1, y1, n) {
    const cols = ['#c6ff3d', '#72f060', '#ffe63c', '#ff9b2e', '#ff5a52', '#3fd8ff', '#ff7ad0'];
    let o = '';
    for (let i = 0; i < n; i++) {
      const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0), r = 1 + rnd() * 2.4;
      o += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${cols[Math.floor(rnd() * cols.length)]}" opacity="${(0.72 + rnd() * 0.28).toFixed(2)}"/>`;
    }
    return o;
  }
  function svgFlower(cx, cy, r, petal, core, rot, op) {
    let o = `<g transform="translate(${cx} ${cy}) rotate(${rot || 0})" opacity="${op == null ? 1 : op}">`;
    for (let ring = 0; ring < 2; ring++) {
      const rr = r * (ring ? 0.62 : 1), pp = ring ? 7 : 9;
      for (let i = 0; i < pp; i++) {
        const a = i * (360 / pp) + ring * 17;
        o += `<ellipse cx="0" cy="${(-rr * 0.52).toFixed(1)}" rx="${(rr * 0.3).toFixed(1)}" ry="${(rr * 0.52).toFixed(1)}" fill="${petal}" transform="rotate(${a.toFixed(1)})"/>`;
      }
    }
    o += `<circle cx="0" cy="0" r="${(r * 0.16).toFixed(1)}" fill="${core}"/></g>`;
    return o;
  }
  function svgLineFlower(cx, cy, r, col, rot) {
    let o = `<g transform="translate(${cx} ${cy}) rotate(${rot || 0})" fill="none" stroke="${col}" stroke-width="1.1">`;
    for (let i = 0; i < 5; i++) o += `<ellipse cx="0" cy="${(-r * 0.52).toFixed(1)}" rx="${(r * 0.28).toFixed(1)}" ry="${(r * 0.5).toFixed(1)}" transform="rotate(${i * 72})"/>`;
    o += `<circle cx="0" cy="0" r="${(r * 0.14).toFixed(1)}"/></g>`;
    return o;
  }
  function svgHouse(x, y, w, h, wall, roof, win) {
    return `<rect x="${x}" y="${y - h}" width="${w}" height="${h}" fill="${wall}"/>` +
      `<path d="M${x - w * 0.12} ${y - h} L${x + w / 2} ${y - h - w * 0.5} L${x + w * 1.12} ${y - h} Z" fill="${roof}"/>` +
      `<path d="M${x - w * 0.12} ${y - h} L${x + w / 2} ${y - h - w * 0.5} L${x + w * 1.12} ${y - h} L${x + w * 0.9} ${y - h + w * 0.08} L${x + w * 0.5} ${y - h - w * 0.3} L${x + w * 0.1} ${y - h + w * 0.08} Z" fill="#ffffff" opacity=".92"/>` +
      `<rect x="${x + w * 0.15}" y="${y - h * 0.7}" width="${w * 0.24}" height="${h * 0.28}" fill="${win}"/>` +
      `<rect x="${x + w * 0.61}" y="${y - h * 0.7}" width="${w * 0.24}" height="${h * 0.28}" fill="${win}"/>` +
      `<rect x="${x + w * 0.42}" y="${y - h * 0.4}" width="${w * 0.17}" height="${h * 0.4}" fill="#5a3a30"/>`;
  }
  function svgPine(x, y, s, col, snow) {
    let o = `<rect x="${x - s * 0.055}" y="${y - s * 0.24}" width="${s * 0.11}" height="${s * 0.24}" fill="#4d3a34"/>`;
    for (let i = 0; i < 3; i++) {
      const t = y - s * 0.2 - i * s * 0.26, w2 = s * (0.42 - i * 0.085), h2 = s * 0.44;
      o += `<path d="M${(x - w2).toFixed(1)} ${t.toFixed(1)} L${x} ${(t - h2).toFixed(1)} L${(x + w2).toFixed(1)} ${t.toFixed(1)} Z" fill="${col}"/>`;
      if (snow) o += `<path d="M${(x - w2 * 0.7).toFixed(1)} ${(t - h2 * 0.34).toFixed(1)} L${x} ${(t - h2).toFixed(1)} L${(x + w2 * 0.7).toFixed(1)} ${(t - h2 * 0.34).toFixed(1)} L${(x + w2 * 0.3).toFixed(1)} ${(t - h2 * 0.42).toFixed(1)} L${x} ${(t - h2 * 0.62).toFixed(1)} L${(x - w2 * 0.3).toFixed(1)} ${(t - h2 * 0.42).toFixed(1)} Z" fill="#ffffff" opacity=".9"/>`;
    }
    return o;
  }
  function svgPalm(x, y, s, col, dir) {
    // x,y = 뿌리, s = 키, dir = 잎이 쏠리는 방향(+1/-1)
    const topX = x + dir * s * 0.22, topY = y - s;
    let o = `<path d="M${x - s * 0.05} ${y} Q${x - dir * s * 0.16} ${y - s * 0.55} ${topX} ${topY} L${topX + s * 0.06} ${topY} Q${x - dir * s * 0.04} ${y - s * 0.55} ${x + s * 0.06} ${y} Z" fill="${col}"/>`;
    for (let i = 0; i < 7; i++) {
      const a = (-165 + i * 26) * Math.PI / 180;
      const len = s * (0.52 - Math.abs(i - 3) * 0.035);
      const ex = topX + Math.cos(a) * len * dir, ey = topY + Math.sin(a) * len * 0.72 + len * 0.24;
      o += `<path d="M${topX.toFixed(1)} ${topY.toFixed(1)} Q${(topX + Math.cos(a) * len * 0.5 * dir).toFixed(1)} ${(topY + Math.sin(a) * len * 0.55 - len * 0.1).toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)} Q${(topX + Math.cos(a) * len * 0.55 * dir).toFixed(1)} ${(topY + Math.sin(a) * len * 0.42 + len * 0.28).toFixed(1)} ${topX.toFixed(1)} ${topY.toFixed(1)} Z" fill="${col}"/>`;
    }
    return o;
  }

  const ART = {
    /* 02 · 한숨 (Breathe) — 노을 지는 서울, 컬러풀한 픽셀 도시 */
    breathe(c) {
      const { w, h, rnd, uid, title, mode } = c, u = uid;
      let o = '';
      if (mode === 'cover') {
        o += `<defs>
          <linearGradient id="${u}sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c7e6fb"/><stop offset=".3" stop-color="#f3c7d6"/><stop offset=".58" stop-color="#ff9aa2"/><stop offset="1" stop-color="#ffb385"/></linearGradient>
          <radialGradient id="${u}sun" cx=".5" cy=".42" r=".62"><stop offset="0" stop-color="#ff4766"/><stop offset=".55" stop-color="#ff6d7c"/><stop offset="1" stop-color="#ffb08e"/></radialGradient>
          <linearGradient id="${u}tow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#cdd6e8"/></linearGradient>
          <linearGradient id="${u}sky2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffc23c"/><stop offset=".5" stop-color="#ff9a2e"/><stop offset="1" stop-color="#ff7b1c"/></linearGradient>
          <radialGradient id="${u}glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffb072" stop-opacity=".55"/><stop offset="1" stop-color="#ff8a80" stop-opacity="0"/></radialGradient>
        </defs>`;
        o += `<rect width="280" height="430" fill="url(#${u}sky)"/>`;
        o += `<circle cx="140" cy="152" r="122" fill="url(#${u}glow)"/><circle cx="140" cy="152" r="90" fill="url(#${u}sun)"/>`;
        // 열기구
        o += `<g transform="translate(40 94)"><ellipse rx="8" ry="10" fill="#ff5a4a"/><path d="M-8 0 Q0 4 8 0" stroke="#fff" stroke-width="1.6" fill="none"/><path d="M-6 6 L0 14 L6 6" stroke="#7a3b8c" stroke-width="1.2" fill="none"/><rect x="-3" y="14" width="6" height="4" rx="1" fill="#7a3b8c"/></g>`;
        const rest = title.replace(/^한숨\s*/, '');
        const tfs = fitFs(rest || 'Breathe', 190, 30, 15);
        o += `<g transform="rotate(-6 140 160)" text-anchor="middle" style="font-family:var(--font-script);font-style:italic;fill:rgba(255,255,255,.94);paint-order:stroke;stroke:rgba(255,86,108,.4);stroke-width:1.2">` +
          `<text x="140" y="139" style="font-size:21px">한숨</text><text x="140" y="177" style="font-size:${tfs.toFixed(1)}px">${esc(rest || 'Breathe')}</text></g>`;
        // 산맥
        o += `<path d="M0 236 Q40 198 82 216 Q118 190 150 214 Q186 194 222 214 Q252 202 280 226 L280 262 L0 262 Z" fill="#c98fb4"/>`;
        o += `<path d="M0 246 Q46 214 92 232 Q134 208 170 236 Q214 212 254 236 Q268 228 280 238 L280 272 L0 272 Z" fill="#f3dbe6" opacity=".92"/>`;
        o += `<path d="M0 252 Q54 230 104 246 Q150 222 196 248 Q238 230 280 246 L280 278 L0 278 Z" fill="#9e8fd0"/>`;
        // N서울타워
        o += `<g><rect x="137.2" y="176" width="5.6" height="78" fill="url(#${u}tow)"/><path d="M134 201 L140 189 L146 201 Z" fill="#eef2f8"/><rect x="134.6" y="199" width="10.8" height="5" rx="1.5" fill="#ffffff"/><rect x="139" y="156" width="2" height="34" fill="#e8edf6"/><circle cx="140" cy="156" r="2" fill="#fff"/></g>`;
        // 색종이
        o += svgConfetti(rnd, 178, 168, 278, 246, 110);
        // 도시
        o += `<rect x="0" y="252" width="280" height="178" fill="#0b2e42"/>`;
        o += svgCity(rnd, 0, 256, 280, 148, 4.2, { bg: 'transparent', bld: ['#2d9bd6', '#1b6fa8', '#e2467c', '#7a44c9', '#17a39a', '#f08a2a', '#3c58c9', '#d63a6a'], win: ['#7fe0ff', '#ffe45c', '#ff9ad0', '#9dffb0', '#ffb35c', '#b39bff'] }, 140);
        o += `<rect x="166" y="264" width="20" height="130" fill="url(#${u}sky2)" stroke="rgba(255,230,150,.6)" stroke-width="1"/>`;
        for (let yy = 271; yy < 392; yy += 7) o += `<rect x="${171 + ((yy / 7 | 0) % 3)}" y="${yy}" width="${(yy / 7 | 0) % 2 ? 4 : 2}" height="2" fill="rgba(255,246,200,.72)"/>`;
        o += `<rect x="0" y="398" width="280" height="32" fill="#0a2a3d"/>`;
        for (let xx = 3; xx < 280; xx += 5) o += `<rect x="${xx}" y="399" width="3" height="2.4" fill="${xx % 3 ? '#62e06a' : '#ffd93b'}"/>`;
        o += svgCity(rnd, 0, 405, 280, 25, 4, { bg: 'transparent', bld: ['#e2467c', '#2d9bd6', '#f08a2a', '#7a44c9', '#17a39a'], win: ['#ffe45c', '#9dffb0', '#7fe0ff'] });
        return o;
      }
      // ── 가로 테이프 라벨 (1000×574) ──
      o += `<defs>
        <linearGradient id="${u}sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe2fa"/><stop offset=".3" stop-color="#f3c7d6"/><stop offset=".58" stop-color="#ff9aa2"/><stop offset="1" stop-color="#ffb385"/></linearGradient>
        <radialGradient id="${u}sun" cx=".5" cy=".42" r=".62"><stop offset="0" stop-color="#ff4766"/><stop offset=".55" stop-color="#ff6d7c"/><stop offset="1" stop-color="#ffb08e"/></radialGradient>
        <linearGradient id="${u}tow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#cdd6e8"/></linearGradient>
        <linearGradient id="${u}sky2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffc23c"/><stop offset=".5" stop-color="#ff9a2e"/><stop offset="1" stop-color="#ff7b1c"/></linearGradient>
      </defs>`;
      o += `<rect width="1000" height="574" fill="url(#${u}sky)"/>`;
      o += `<circle cx="500" cy="176" r="150" fill="url(#${u}sun)"/>`;
      o += `<g transform="translate(118 118)"><ellipse rx="15" ry="19" fill="#ff5a4a"/><path d="M-15 0 Q0 8 15 0" stroke="#fff" stroke-width="3" fill="none"/><path d="M-11 11 L0 26 L11 11" stroke="#7a3b8c" stroke-width="2.4" fill="none"/><rect x="-6" y="26" width="12" height="8" rx="2" fill="#7a3b8c"/></g>`;
      o += `<g transform="rotate(-5 500 230)" text-anchor="middle" style="font-family:var(--font-script);font-style:italic;fill:rgba(255,255,255,.95);paint-order:stroke;stroke:rgba(255,86,108,.4);stroke-width:2">` +
        `<text x="500" y="196" style="font-size:34px">한숨</text><text x="500" y="262" style="font-size:62px">Breathe</text></g>`;
      o += `<path d="M0 318 Q120 252 250 290 Q360 240 470 300 Q560 268 650 300 L650 342 L0 342 Z" fill="#c98fb4"/>`;
      o += `<path d="M0 328 Q120 276 250 308 Q380 262 500 316 L500 350 L0 350 Z" fill="#f3dbe6" opacity=".9"/>`;
      o += `<path d="M1000 318 Q880 252 750 290 Q640 240 530 300 Q440 268 350 300 L350 342 L1000 342 Z" fill="#c98fb4"/>`;
      o += `<path d="M1000 328 Q880 276 750 308 Q620 262 500 316 L500 350 L1000 350 Z" fill="#f3dbe6" opacity=".9"/>`;
      o += `<g><rect x="494.5" y="222" width="11" height="120" fill="url(#${u}tow)"/><path d="M488 266 L500 240 L512 266 Z" fill="#eef2f8"/><rect x="488" y="262" width="24" height="10" rx="3" fill="#fff"/><rect x="498" y="184" width="4" height="62" fill="#e8edf6"/><circle cx="500" cy="184" r="4" fill="#fff"/></g>`;
      o += svgConfetti(rnd, 620, 226, 968, 326, 180);
      o += `<rect x="0" y="336" width="1000" height="238" fill="#0b2e42"/>`;
      o += svgCity(rnd, 0, 344, 1000, 206, 6.6, { bg: 'transparent', bld: ['#2d9bd6', '#1b6fa8', '#e2467c', '#7a44c9', '#17a39a', '#f08a2a', '#3c58c9', '#d63a6a'], win: ['#7fe0ff', '#ffe45c', '#ff9ad0', '#9dffb0', '#ffb35c', '#b39bff'] }, 260);
      o += `<rect x="682" y="360" width="74" height="186" fill="url(#${u}sky2)" stroke="rgba(255,230,150,.6)" stroke-width="2"/>`;
      for (let yy = 370; yy < 538; yy += 11) o += `<rect x="${694 + ((yy / 11 | 0) % 3) * 9}" y="${yy}" width="${(yy / 11 | 0) % 2 ? 13 : 6}" height="3.4" fill="rgba(255,246,200,.72)"/>`;
      o += `<rect x="0" y="550" width="1000" height="24" fill="#0a2a3d"/>`;
      for (let xx = 4; xx < 1000; xx += 8) o += `<rect x="${xx}" y="551" width="5" height="4" fill="${xx % 3 ? '#62e06a' : '#ffd93b'}"/>`;
      return o;
    },

    /* 01 · The End Of The World — 짙은 남색 다이어리 커버 */
    endworld(c) {
      const { w, h, rnd, uid, title, artist, mode } = c, u = uid;
      let o = '';
      const lines = (ww, hh) => {
        let s = '';
        for (let y = 18; y < hh; y += (mode === 'cover' ? 15 : 20)) s += `<line x1="0" y1="${y}" x2="${ww}" y2="${y}" stroke="rgba(210,222,250,.075)" stroke-width="1"/>`;
        return s;
      };
      if (mode === 'cover') {
        o += `<defs><linearGradient id="${u}bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#22356b"/><stop offset=".5" stop-color="#1a2b5c"/><stop offset="1" stop-color="#10193c"/></linearGradient>
          <radialGradient id="${u}vg" cx=".5" cy=".45" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#050a1c" stop-opacity=".55"/></radialGradient></defs>`;
        o += `<rect width="280" height="430" fill="url(#${u}bg)"/>` + lines(280, 430);
        o += `<rect x="7" y="7" width="266" height="416" fill="none" stroke="rgba(214,224,248,.22)" stroke-width="1"/><rect x="11" y="11" width="258" height="408" fill="none" stroke="rgba(214,224,248,.10)" stroke-width="1"/>`;
        const low = title.toLowerCase();
        const tx = (x, y, str, fs, extra) => `<text x="${x}" y="${y}" text-anchor="middle" style="font-family:Georgia,'Times New Roman',serif;font-weight:700;fill:#ebe3ca;${extra || ''}">${esc(str)}</text>`;
        o += `<g style="filter:drop-shadow(1px 1.5px 0 rgba(6,10,26,.85))">`;
        if (low === 'the end of the world') {
          o += tx(140, 112, 'THE END', 20, 'letter-spacing:5px;') + tx(140, 206, 'Of The', 42, 'font-style:italic;letter-spacing:.5px;') + tx(132, 336, 'World', 40, 'letter-spacing:1px;') + tx(230, 340, '· 1', 15, 'letter-spacing:2px;');
        } else {
          o += tx(140, 196, title, fitFs(title, 220, 34, 13), 'letter-spacing:.5px;') + tx(224, 240, '· 1', 15, 'letter-spacing:2px;');
        }
        o += `</g>`;
        o += `<g opacity=".75">${tx(140, 392, String(artist || '').toUpperCase(), 9, 'letter-spacing:3px;font-weight:600;')}</g>`;
        o += `<rect width="280" height="430" fill="url(#${u}vg)"/>`;
        return o;
      }
      // tape
      o += `<defs><linearGradient id="${u}bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#253a74"/><stop offset=".5" stop-color="#1b2d60"/><stop offset="1" stop-color="#111b40"/></linearGradient>
        <radialGradient id="${u}vg" cx=".5" cy=".45" r=".8"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#050a1c" stop-opacity=".5"/></radialGradient></defs>`;
      o += `<rect width="1000" height="574" fill="url(#${u}bg)"/>` + lines(1000, 574);
      const cx = 790, cy = 250;
      o += `<g fill="none" stroke="rgba(232,225,204,.32)" stroke-width="2"><circle cx="${cx}" cy="${cy}" r="126"/><circle cx="${cx}" cy="${cy}" r="108"/><circle cx="${cx}" cy="${cy}" r="90"/><circle cx="${cx}" cy="${cy}" r="62"/><circle cx="${cx}" cy="${cy}" r="22" fill="rgba(232,225,204,.25)"/></g>`;
      o += `<text x="${cx}" y="${cy + 10}" text-anchor="middle" style="font-family:Georgia,serif;font-size:26px;font-weight:700;fill:rgba(236,228,206,.85);letter-spacing:3px">1962</text>`;
      o += `<text x="96" y="180" style="font-family:var(--font-script);font-style:italic;font-size:56px;fill:rgba(236,228,206,.88)">Side A</text>`;
      o += `<text x="100" y="236" style="font-family:Georgia,serif;font-size:17px;font-weight:700;letter-spacing:5px;fill:rgba(236,228,206,.7)">${esc(String(artist || '').toUpperCase())}</text>`;
      o += `<rect width="1000" height="574" fill="url(#${u}vg)"/>`;
      return o;
    },

    /* 03 · Wink SELECTION — 장미빛 플로럴 + 패션 일러스트 */
    wink(c) {
      const { rnd, uid, title, mode } = c, u = uid;
      let o = '';
      if (mode === 'cover') {
        o += `<defs><radialGradient id="${u}bg" cx=".45" cy=".42" r=".85"><stop offset="0" stop-color="#b15c69"/><stop offset=".55" stop-color="#93414e"/><stop offset="1" stop-color="#6f2f3b"/></radialGradient>
          <linearGradient id="${u}skin" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f8ddd1"/><stop offset="1" stop-color="#e2b3a6"/></linearGradient>
          <linearGradient id="${u}hair" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4a242a"/><stop offset="1" stop-color="#2a1216"/></linearGradient>
          <radialGradient id="${u}pet" cx=".4" cy=".35" r=".75"><stop offset="0" stop-color="#fbeceb"/><stop offset=".65" stop-color="#f0cfd0"/><stop offset="1" stop-color="#d8a8ac"/></radialGradient></defs>`;
        o += `<rect width="280" height="430" fill="url(#${u}bg)"/>`;
        // 흰 꽃선 패턴
        for (let i = 0; i < 26; i++) o += svgLineFlower(10 + rnd() * 260, 10 + rnd() * 410, 4 + rnd() * 5, 'rgba(255,228,228,.42)', rnd() * 72);
        // 잎 가지
        for (let i = 0; i < 9; i++) { const x = rnd() * 280, y = rnd() * 430; o += `<path d="M${x.toFixed(1)} ${y.toFixed(1)} q10 -16 24 -6 q-10 16 -24 6 Z" fill="rgba(255,222,222,.30)"/>`; }
        // 여성 일러스트 (오른쪽)
        o += `<g>
          <path d="M196 330 Q170 356 158 430 L280 430 L280 310 Q246 322 226 300 Z" fill="#e9c0b4" opacity=".95"/>
          <path d="M214 292 Q240 276 262 292 Q276 312 268 356 L250 400 Q228 380 214 344 Z" fill="url(#${u}hair)"/>
          <path d="M188 236 Q182 276 196 306 Q206 322 222 318 Q238 312 240 282 Q244 246 224 226 Q206 214 188 236 Z" fill="url(#${u}skin)"/>
          <path d="M186 240 Q178 210 200 196 Q230 180 256 204 Q272 222 262 262 Q256 232 236 224 Q210 216 196 238 Z" fill="url(#${u}hair)"/>
          <circle cx="266" cy="214" r="20" fill="url(#${u}hair)"/>
          <path d="M206 262 Q214 268 222 262" fill="none" stroke="#4a242a" stroke-width="1.8" stroke-linecap="round"/>
          <path d="M212 292 Q218 297 225 292" fill="none" stroke="#c05a62" stroke-width="2" stroke-linecap="round"/>
          <ellipse cx="236" cy="282" rx="8" ry="5" fill="#e8959a" opacity=".45"/>
          <path d="M200 218 Q214 202 236 212" fill="none" stroke="rgba(255,225,225,.5)" stroke-width="1.2"/>
        </g>`;
        o += svgFlower(38, 128, 52, 'url(#'+u+'pet)', '#e9b9b4', 12) + svgFlower(236, 364, 62, 'url(#'+u+'pet)', '#e9b9b4', 30, .95) + svgFlower(46, 356, 46, 'url(#'+u+'pet)', '#e9b9b4', 50, .95) + svgFlower(230, 70, 26, 'url(#'+u+'pet)', '#e9b9b4', 8, .9);
        // 타이틀
        o += `<g text-anchor="middle" style="filter:drop-shadow(0 1.5px 2px rgba(60,20,26,.55))">
          <line x1="70" y1="196" x2="122" y2="196" stroke="rgba(255,235,235,.75)" stroke-width="1"/><line x1="158" y1="196" x2="218" y2="196" stroke="rgba(255,235,235,.75)" stroke-width="1"/>
          <text x="140" y="212" style="font-family:Georgia,serif;font-style:italic;font-size:44px;fill:#fff6f5">${esc(title.toLowerCase() === 'wink selection' ? 'Wink' : title)}</text>
          <text x="140" y="238" style="font-family:Georgia,serif;font-size:10px;letter-spacing:6px;fill:#fbeff0">${esc(title.toLowerCase() === 'wink selection' ? 'SELECTION' : '응답하라 1972')}</text>
          <circle cx="118" cy="250" r="1.6" fill="rgba(255,235,235,.8)"/><circle cx="140" cy="250" r="1.6" fill="rgba(255,235,235,.8)"/><circle cx="162" cy="250" r="1.6" fill="rgba(255,235,235,.8)"/>
        </g>`;
        return o;
      }
      o += `<defs><radialGradient id="${u}bg" cx=".5" cy=".42" r=".85"><stop offset="0" stop-color="#b35e6b"/><stop offset=".55" stop-color="#93414e"/><stop offset="1" stop-color="#6f2f3b"/></radialGradient>
        <radialGradient id="${u}pet" cx=".4" cy=".35" r=".75"><stop offset="0" stop-color="#fbeceb"/><stop offset=".65" stop-color="#f0cfd0"/><stop offset="1" stop-color="#d8a8ac"/></radialGradient></defs>`;
      o += `<rect width="1000" height="574" fill="url(#${u}bg)"/>`;
      for (let i = 0; i < 70; i++) o += svgLineFlower(12 + rnd() * 976, 12 + rnd() * 550, 5 + rnd() * 7, 'rgba(255,228,228,.38)', rnd() * 72);
      o += svgFlower(96, 130, 96, 'url(#' + u + 'pet)', '#e9b9b4', 10, .92) + svgFlower(910, 420, 104, 'url(#' + u + 'pet)', '#e9b9b4', 30, .92) + svgFlower(880, 96, 56, 'url(#' + u + 'pet)', '#e9b9b4', 50, .85) + svgFlower(130, 470, 62, 'url(#' + u + 'pet)', '#e9b9b4', 22, .85);
      o += `<text x="500" y="320" text-anchor="middle" style="font-family:Georgia,serif;font-style:italic;font-size:150px;fill:rgba(255,238,238,.16)">Wink</text>`;
      return o;
    },

    /* 04 · 여름밤 라디오 — 달빛 바다와 야자수 */
    summer(c) {
      const { rnd, uid, title, mode } = c, u = uid;
      let o = '';
      const stars = (ww, hh, n) => { let s = ''; for (let i = 0; i < n; i++) s += `<circle cx="${(rnd() * ww).toFixed(1)}" cy="${(rnd() * hh * 0.6).toFixed(1)}" r="${(0.6 + rnd() * 1.3).toFixed(1)}" fill="#fff8d8" opacity="${(0.4 + rnd() * 0.6).toFixed(2)}"/>`; return s; };
      const waves = (y0, ww, col) => {
        let s = '';
        for (let i = 0; i < 10; i++) { const y = y0 + i * (i + 1.6) * 2.2; if (y < y0 + (mode === 'cover' ? 150 : 220)) s += `<line x1="${(rnd() * ww * 0.7).toFixed(0)}" y1="${y.toFixed(1)}" x2="${(rnd() * ww * 0.7 + ww * 0.3).toFixed(0)}" y2="${y.toFixed(1)}" stroke="${col}" stroke-width="${(1 + i * 0.15).toFixed(1)}" opacity="${(0.5 - i * 0.035).toFixed(2)}"/>`; }
        return s;
      };
      const arcs = (cx, cy, col) => { let s = ''; for (let i = 1; i <= 4; i++) s += `<path d="M${cx + i * 13} ${cy - i * 13} A${i * 18} ${i * 18} 0 0 1 ${cx + i * 13} ${cy + i * 13}" fill="none" stroke="${col}" stroke-width="1.8" opacity="${0.75 - i * 0.13}"/>`; return s; };
      if (mode === 'cover') {
        o += `<defs><linearGradient id="${u}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#042a3e"/><stop offset=".45" stop-color="#0c4f66"/><stop offset=".7" stop-color="#177f88"/><stop offset="1" stop-color="#0a4a5e"/></linearGradient>
          <radialGradient id="${u}moon" cx=".42" cy=".38" r=".7"><stop offset="0" stop-color="#fffbe6"/><stop offset=".7" stop-color="#ffeeb0"/><stop offset="1" stop-color="#f2cf7e"/></radialGradient>
          <radialGradient id="${u}mg" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff2b0" stop-opacity=".55"/><stop offset="1" stop-color="#fff2b0" stop-opacity="0"/></radialGradient></defs>`;
        o += `<rect width="280" height="430" fill="url(#${u}bg)"/>` + stars(280, 430, 46);
        o += `<circle cx="206" cy="88" r="80" fill="url(#${u}mg)"/><circle cx="206" cy="88" r="38" fill="url(#${u}moon)"/><circle cx="194" cy="78" r="6" fill="#f0d896" opacity=".5"/><circle cx="216" cy="100" r="9" fill="#f0d896" opacity=".4"/>`;
        o += `<rect x="0" y="268" width="280" height="162" fill="#093d52"/>`;
        o += `<ellipse cx="206" cy="300" rx="30" ry="7" fill="#fff2b0" opacity=".45"/><ellipse cx="206" cy="318" rx="22" ry="5" fill="#fff2b0" opacity=".32"/><ellipse cx="206" cy="334" rx="15" ry="4" fill="#fff2b0" opacity=".22"/>`;
        o += waves(276, 280, '#bfeaf2');
        o += svgPalm(24, 430, 190, '#052a38', 1) + svgPalm(268, 430, 150, '#052a38', -1);
        o += arcs(36, 52, '#ffd46a');
        o += `<circle cx="36" cy="52" r="4.5" fill="#ffd46a"/>`;
        // 등불
        for (let i = 0; i < 12; i++) o += `<circle cx="${(20 + rnd() * 240).toFixed(1)}" cy="${(290 + rnd() * 84).toFixed(1)}" r="${(1.4 + rnd() * 1.6).toFixed(1)}" fill="#ffcf6a" opacity="${(0.5 + rnd() * 0.5).toFixed(2)}"/>`;
        o += `<text x="140" y="404" text-anchor="middle" style="font-family:var(--font);font-weight:800;font-size:${fitFs(title, 236, 25, 13).toFixed(1)}px;fill:#fff8e6;letter-spacing:2px;filter:drop-shadow(0 2px 3px rgba(0,20,30,.6))">${esc(title)}</text>`;
        return o;
      }
      o += `<defs><linearGradient id="${u}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#042a3e"/><stop offset=".42" stop-color="#0c4f66"/><stop offset=".66" stop-color="#177f88"/><stop offset="1" stop-color="#0a4a5e"/></linearGradient>
        <radialGradient id="${u}moon" cx=".42" cy=".38" r=".7"><stop offset="0" stop-color="#fffbe6"/><stop offset=".7" stop-color="#ffeeb0"/><stop offset="1" stop-color="#f2cf7e"/></radialGradient></defs>`;
      o += `<rect width="1000" height="574" fill="url(#${u}bg)"/>` + stars(1000, 574, 110);
      o += `<circle cx="760" cy="140" r="52" fill="url(#${u}moon)"/>`;
      o += `<rect x="0" y="352" width="1000" height="222" fill="#093d52"/>`;
      o += `<ellipse cx="760" cy="388" rx="46" ry="9" fill="#fff2b0" opacity=".4"/><ellipse cx="760" cy="412" rx="32" ry="6" fill="#fff2b0" opacity=".28"/><ellipse cx="760" cy="432" rx="20" ry="5" fill="#fff2b0" opacity=".2"/>`;
      o += waves(358, 1000, '#bfeaf2');
      o += svgPalm(72, 574, 336, '#052a38', 1) + svgPalm(944, 574, 300, '#052a38', -1);
      o += `<circle cx="132" cy="106" r="7" fill="#ffd46a"/>` + arcs(132, 106, '#ffd46a');
      for (let i = 0; i < 26; i++) o += `<circle cx="${(40 + rnd() * 920).toFixed(1)}" cy="${(380 + rnd() * 160).toFixed(1)}" r="${(1.6 + rnd() * 2).toFixed(1)}" fill="#ffcf6a" opacity="${(0.5 + rnd() * 0.5).toFixed(2)}"/>`;
      return o;
    },

    /* 05 · 골목길 오후 — 노을 진 골목의 지붕과 전선 */
    alley(c) {
      const { rnd, uid, title, mode } = c, u = uid;
      let o = '';
      const roofs = (ww, y0, hh, n) => {
        let s = '';
        let x = -ww * 0.03;
        for (let i = 0; i < n; i++) {
          const bw = (ww / n) * (0.9 + rnd() * 0.5), bh = hh * (0.42 + rnd() * 0.42), ty = y0 - bh;
          const col = i % 2 ? '#3b2950' : '#4b3059';
          s += `<rect x="${x.toFixed(1)}" y="${ty.toFixed(1)}" width="${(bw + 6).toFixed(1)}" height="${(bh + 4).toFixed(1)}" fill="${col}"/>`;
          s += `<path d="M${(x - 6).toFixed(1)} ${ty.toFixed(1)} L${(x + bw / 2).toFixed(1)} ${(ty - bh * 0.26).toFixed(1)} L${(x + bw + 6).toFixed(1)} ${ty.toFixed(1)} Z" fill="#2c1e40"/>`;
          const cols = Math.max(1, Math.floor(bw / 20));
          for (let cxx = 0; cxx < cols; cxx++) for (let r = 0; r < 2; r++) if (rnd() < 0.62) s += `<rect x="${(x + 7 + cxx * 20).toFixed(1)}" y="${(ty + 10 + r * 18).toFixed(1)}" width="8" height="10" fill="${rnd() < 0.3 ? '#ffe9a8' : '#ffc861'}" opacity="${(0.6 + rnd() * 0.4).toFixed(2)}"/>`;
          x += bw + 2;
        }
        return s;
      };
      const wires = (ww, y, col) => {
        let s = `<path d="M0 ${y} Q${ww * 0.25} ${y + 26} ${ww * 0.5} ${y + 6} T${ww} ${y + 12}" fill="none" stroke="${col}" stroke-width="1.6" opacity=".8"/><path d="M0 ${y - 14} Q${ww * 0.3} ${y + 12} ${ww * 0.6} ${y - 6} T${ww} ${y - 10}" fill="none" stroke="${col}" stroke-width="1.2" opacity=".65"/>`;
        return s;
      };
      if (mode === 'cover') {
        o += `<defs><linearGradient id="${u}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd888"/><stop offset=".34" stop-color="#fba560"/><stop offset=".58" stop-color="#d9666f"/><stop offset=".78" stop-color="#7a4272"/><stop offset="1" stop-color="#3c2b56"/></linearGradient>
          <radialGradient id="${u}sun" cx=".5" cy=".45" r=".55"><stop offset="0" stop-color="#fffbe0"/><stop offset=".6" stop-color="#ffe38f"/><stop offset="1" stop-color="#ffb85c"/></radialGradient></defs>`;
        o += `<rect width="280" height="430" fill="url(#${u}bg)"/>`;
        o += `<circle cx="140" cy="204" r="84" fill="#ffe6a0" opacity=".35"/><circle cx="140" cy="204" r="50" fill="url(#${u}sun)"/>`;
        for (let i = 0; i < 8; i++) o += `<ellipse cx="${(30 + rnd() * 220).toFixed(1)}" cy="${(60 + rnd() * 110).toFixed(1)}" rx="${(24 + rnd() * 28).toFixed(1)}" ry="${(6 + rnd() * 6).toFixed(1)}" fill="#ffe9c0" opacity="${(0.18 + rnd() * 0.2).toFixed(2)}"/>`;
        o += `<rect x="24" y="238" width="5" height="192" fill="#2a1c3c"/><rect x="6" y="252" width="40" height="3.4" fill="#2a1c3c"/><rect x="10" y="264" width="32" height="2.6" fill="#2a1c3c"/>`;
        o += wires(280, 262, '#2a1c3c');
        o += roofs(280, 396, 108, 6);
        o += `<rect x="0" y="392" width="280" height="38" fill="#2a1c3c"/>`;
        for (let i = 0; i < 16; i++) o += `<circle cx="${(14 + i * 17).toFixed(1)}" cy="${(370 + Math.sin(i * 1.3) * 12).toFixed(1)}" r="2.4" fill="${i % 2 ? '#ffe27a' : '#ffb45c'}" opacity=".95"/>`;
        o += `<text x="140" y="418" text-anchor="middle" style="font-family:var(--font);font-weight:800;font-size:${fitFs(title, 240, 26, 13).toFixed(1)}px;fill:#fff6e2;letter-spacing:2px;filter:drop-shadow(0 2px 2px rgba(40,18,50,.7))">${esc(title)}</text>`;
        return o;
      }
      o += `<defs><linearGradient id="${u}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd888"/><stop offset=".34" stop-color="#fba560"/><stop offset=".58" stop-color="#d9666f"/><stop offset=".78" stop-color="#7a4272"/><stop offset="1" stop-color="#3c2b56"/></linearGradient>
        <radialGradient id="${u}sun" cx=".5" cy=".45" r=".55"><stop offset="0" stop-color="#fffbe0"/><stop offset=".6" stop-color="#ffe38f"/><stop offset="1" stop-color="#ffb85c"/></radialGradient></defs>`;
      o += `<rect width="1000" height="574" fill="url(#${u}bg)"/>`;
      o += `<circle cx="500" cy="270" r="140" fill="#ffe6a0" opacity=".32"/><circle cx="500" cy="270" r="84" fill="url(#${u}sun)"/>`;
      o += `<rect x="70" y="300" width="9" height="274" fill="#2a1c3c"/><rect x="40" y="322" width="72" height="6" fill="#2a1c3c"/>`;
      o += `<rect x="912" y="286" width="9" height="288" fill="#2a1c3c"/><rect x="880" y="308" width="74" height="6" fill="#2a1c3c"/>`;
      o += wires(1000, 336, '#2a1c3c');
      o += roofs(1000, 552, 170, 12);
      for (let i = 0; i < 34; i++) o += `<circle cx="${(24 + i * 29).toFixed(1)}" cy="${(512 + Math.sin(i * 1.1) * 16).toFixed(1)}" r="3.2" fill="${i % 2 ? '#ffe27a' : '#ffb45c'}" opacity=".95"/>`;
      return o;
    },

    /* 06 · 별빛 드라이브 — 보랏빛 밤 도로와 네온 격자 */
    drive(c) {
      const { rnd, uid, title, mode } = c, u = uid;
      let o = '';
      const sun = (cx, cy, r) => {
        let s = `<defs><linearGradient id="${u}sun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe45c"/><stop offset=".5" stop-color="#ff7aa8"/><stop offset="1" stop-color="#c94ad8"/></linearGradient></defs>`;
        s += `<circle cx="${cx}" cy="${cy}" r="${r * 1.5}" fill="#ff5aa8" opacity=".22"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${u}sun)"/>`;
        for (let i = 0; i < 6; i++) s += `<rect x="${cx - r}" y="${cy + r * 0.1 + i * r * 0.17}" width="${r * 2}" height="${r * (0.03 + i * 0.014)}" fill="#241a70"/>`;
        return s;
      };
      const grid = (ww, hy, hh) => {
        let s = '';
        const vx = ww / 2;
        for (let i = -10; i <= 10; i++) s += `<line x1="${vx}" y1="${hy}" x2="${vx + i * ww * 0.16}" y2="${hy + hh}" stroke="${i % 2 ? '#ff5ad0' : '#4fe6ff'}" stroke-width="1.4" opacity=".62"/>`;
        for (let i = 1; i <= 8; i++) { const y = hy + Math.pow(i / 8, 1.8) * hh; s += `<line x1="0" y1="${y.toFixed(1)}" x2="${ww}" y2="${y.toFixed(1)}" stroke="#6b58ff" stroke-width="${(0.8 + i * 0.2).toFixed(1)}" opacity=".55"/>`; }
        return s;
      };
      const stars = (ww, hh, n) => { let s = ''; for (let i = 0; i < n; i++) s += `<circle cx="${(rnd() * ww).toFixed(1)}" cy="${(rnd() * hh * 0.55).toFixed(1)}" r="${(0.6 + rnd() * 1.4).toFixed(1)}" fill="#f4ecff" opacity="${(0.4 + rnd() * 0.6).toFixed(2)}"/>`; return s; };
      if (mode === 'cover') {
        o += `<defs><linearGradient id="${u}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c0a34"/><stop offset=".45" stop-color="#221868"/><stop offset=".66" stop-color="#5a2bb5"/><stop offset="1" stop-color="#140f46"/></linearGradient></defs>`;
        o += `<rect width="280" height="430" fill="url(#${u}bg)"/>` + stars(280, 430, 60);
        o += sun(140, 168, 64);
        o += `<rect x="0" y="256" width="280" height="174" fill="#120c40"/>` + grid(280, 256, 174);
        o += `<path d="M20 430 Q90 350 132 300 L148 300 Q190 350 260 430 Z" fill="#1c1458" stroke="#4fe6ff" stroke-width="1.4" opacity=".8"/>`;
        o += `<line x1="140" y1="300" x2="140" y2="430" stroke="#ffe45c" stroke-width="2.4" stroke-dasharray="12 9" opacity=".85"/>`;
        o += `<text x="140" y="412" text-anchor="middle" style="font-family:var(--font);font-weight:800;font-size:${fitFs(title, 236, 25, 13).toFixed(1)}px;fill:#f2ecff;letter-spacing:2px;filter:drop-shadow(0 0 6px rgba(255,90,208,.8))">${esc(title)}</text>`;
        return o;
      }
      o += `<defs><linearGradient id="${u}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c0a34"/><stop offset=".45" stop-color="#221868"/><stop offset=".66" stop-color="#5a2bb5"/><stop offset="1" stop-color="#140f46"/></linearGradient></defs>`;
      o += `<rect width="1000" height="574" fill="url(#${u}bg)"/>` + stars(1000, 574, 130);
      o += sun(500, 210, 110);
      o += `<rect x="0" y="352" width="1000" height="222" fill="#120c40"/>` + grid(1000, 352, 222);
      o += `<path d="M60 574 Q300 440 462 384 L538 384 Q700 440 940 574 Z" fill="#1c1458" stroke="#4fe6ff" stroke-width="2" opacity=".8"/>`;
      o += `<line x1="500" y1="384" x2="500" y2="574" stroke="#ffe45c" stroke-width="4" stroke-dasharray="22 16" opacity=".85"/>`;
      o += `<path d="M120 420 Q200 396 280 410" fill="none" stroke="#ff5ad0" stroke-width="3" opacity=".7"/><path d="M720 414 Q800 400 880 424" fill="none" stroke="#4fe6ff" stroke-width="3" opacity=".7"/>`;
      return o;
    },

    /* 07 · 첫눈 오는 날 — 눈 내리는 마을 */
    snow(c) {
      const { rnd, uid, title, mode } = c, u = uid;
      let o = '';
      const flakes = (ww, hh, n) => { let s = ''; for (let i = 0; i < n; i++) s += `<circle cx="${(rnd() * ww).toFixed(1)}" cy="${(rnd() * hh).toFixed(1)}" r="${(0.8 + rnd() * 1.8).toFixed(1)}" fill="#ffffff" opacity="${(0.5 + rnd() * 0.5).toFixed(2)}"/>`; return s; };
      if (mode === 'cover') {
        o += `<defs><linearGradient id="${u}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9f6fe"/><stop offset=".42" stop-color="#b2d8f0"/><stop offset=".72" stop-color="#7fb1d8"/><stop offset="1" stop-color="#5c90c0"/></linearGradient></defs>`;
        o += `<rect width="280" height="430" fill="url(#${u}bg)"/>`;
        o += `<circle cx="214" cy="76" r="42" fill="#fff7d0" opacity=".35"/><circle cx="214" cy="76" r="26" fill="#fff8dc"/>`;
        o += `<path d="M0 300 Q70 250 150 282 Q220 252 280 286 L280 430 L0 430 Z" fill="#eef7fd"/>`;
        o += `<path d="M0 344 Q80 310 170 334 Q240 314 280 336 L280 430 L0 430 Z" fill="#ffffff" opacity=".92"/>`;
        o += svgPine(30, 396, 84, '#2f6b7e', true) + svgPine(248, 392, 76, '#2f6b7e', true) + svgPine(96, 372, 52, '#3b7f90', true);
        o += svgHouse(118, 396, 56, 44, '#d9b79a', '#7a4a3e', '#ffd97a') + svgHouse(176, 388, 42, 34, '#c9a98f', '#6a4038', '#ffd97a') + svgHouse(58, 388, 40, 32, '#d2b296', '#7a4a3e', '#ffd97a');
        o += `<rect x="0" y="394" width="280" height="36" fill="#f4fafe"/>`;
        o += flakes(280, 430, 70);
        o += `<text x="140" y="416" text-anchor="middle" style="font-family:var(--font);font-weight:800;font-size:${fitFs(title, 236, 25, 13).toFixed(1)}px;fill:#25496a;letter-spacing:2px">${esc(title)}</text>`;
        return o;
      }
      o += `<defs><linearGradient id="${u}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9f6fe"/><stop offset=".42" stop-color="#b2d8f0"/><stop offset=".72" stop-color="#7fb1d8"/><stop offset="1" stop-color="#5c90c0"/></linearGradient></defs>`;
      o += `<rect width="1000" height="574" fill="url(#${u}bg)"/>`;
      o += `<circle cx="790" cy="108" r="64" fill="#fff7d0" opacity=".32"/><circle cx="790" cy="108" r="38" fill="#fff8dc"/>`;
      o += `<path d="M0 384 Q150 320 330 366 Q500 326 680 368 Q840 336 1000 372 L1000 574 L0 574 Z" fill="#eef7fd"/>`;
      o += `<path d="M0 448 Q180 414 380 440 Q560 418 760 444 Q900 426 1000 440 L1000 574 L0 574 Z" fill="#ffffff" opacity=".93"/>`;
      o += svgPine(70, 520, 140, '#2f6b7e', true) + svgPine(936, 520, 150, '#2f6b7e', true) + svgPine(190, 480, 90, '#3b7f90', true) + svgPine(830, 474, 88, '#3b7f90', true);
      o += svgHouse(360, 510, 104, 82, '#d9b79a', '#7a4a3e', '#ffd97a') + svgHouse(482, 500, 80, 66, '#c9a98f', '#6a4038', '#ffd97a') + svgHouse(574, 508, 90, 72, '#d2b296', '#7a4a3e', '#ffd97a') + svgHouse(690, 494, 62, 50, '#d9b79a', '#6a4038', '#ffd97a');
      o += `<rect x="0" y="516" width="1000" height="58" fill="#f4fafe"/>`;
      o += flakes(1000, 574, 150);
      return o;
    },

    /* 믹스테이프 — 한 테이프에 여러 곡을 1·2·3… 번호로 담은 플레이리스트 테이프 */
    mixtape(c) {
      const { w, h, uid, title, mode, rnd, mixLines } = c, u = uid;
      const lines = (mixLines && mixLines.length) ? mixLines : ['1. 수록곡을 골라 담아 보세요'];
      const r = makeRng((c.seed || 3.3) * 13.7);
      const hue = (c.seed || 3.3) * 57 % 360;
      const c1 = `hsl(${hue.toFixed(0)} 72% 46%)`, c2 = `hsl(${((hue + 48) % 360).toFixed(0)} 78% 58%)`, c3 = `hsl(${((hue + 210) % 360).toFixed(0)} 62% 34%)`;
      let o = '';
      if (mode === 'cover') {
        o += `<defs><linearGradient id="${u}bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c3}"/><stop offset=".55" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
          <radialGradient id="${u}gl" cx=".5" cy=".3" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>`;
        o += `<rect width="280" height="430" fill="url(#${u}bg)"/>`;
        o += `<rect width="280" height="430" fill="url(#${u}gl)"/>`;
        for (let i = 0; i < 22; i++) {
          const x = r() * 280, y = r() * 430, rad = 8 + r() * 44;
          o += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rad.toFixed(1)}" fill="#fff" opacity="${(0.04 + r() * 0.07).toFixed(2)}"/>`;
        }
        o += `<g transform="translate(0 0)"><rect x="14" y="14" width="252" height="402" rx="12" fill="none" stroke="rgba(255,255,255,.52)" stroke-width="1.6"/>`;
        o += `<text x="140" y="62" text-anchor="middle" style="font-family:var(--font-disp);font-weight:800;font-size:15px;letter-spacing:6px;fill:rgba(255,255,255,.86)">MIXTAPE</text>`;
        o += `<rect x="40" y="74" width="200" height="52" rx="9" fill="rgba(255,255,255,.94)" stroke="rgba(30,20,10,.45)" stroke-width="1.4"/>`;
        o += `<rect x="46" y="80" width="188" height="40" rx="6" fill="none" stroke="rgba(220,90,30,.5)" stroke-width="1"/>`;
        const tf = fitFs(title, 168, 14, 7.5);
        o += `<text x="140" y="106" text-anchor="middle" style="font-family:var(--font);font-weight:800;font-size:${tf.toFixed(1)}px;fill:#26221d">${esc(title)}</text>`;
        o += `<line x1="60" y1="112" x2="220" y2="112" stroke="rgba(224,98,40,.55)" stroke-width="1"/>`;
        o += `<text x="140" y="146" text-anchor="middle" style="font-family:var(--font);font-weight:800;font-size:9px;letter-spacing:2px;fill:rgba(255,255,255,.9)">SIDE A · ${lines.length} TRACKS</text>`;
        o += `</g>`;
        // 번호 수록곡 목록 (1. 2. 3. …)
        const maxC = Math.min(lines.length, 7);
        const lh = 30, y0 = 176;
        o += `<rect x="24" y="${y0 - 10}" width="232" height="${maxC * lh + 16}" rx="8" fill="rgba(18,14,20,.56)" stroke="rgba(255,255,255,.24)" stroke-width="1"/>`;
        for (let i = 0; i < maxC; i++) {
          o += `<text x="86" y="${y0 + 10 + i * lh}" style="font-family:var(--font);font-weight:800;font-size:11px;fill:${i === 0 ? '#ffd58a' : '#fff'}">${esc(lines[i])}</text>`;
          o += `<line x1="36" y1="${y0 + 20 + i * lh}" x2="244" y2="${y0 + 20 + i * lh}" stroke="rgba(255,255,255,.14)" stroke-width="1"/>`;
        }
        if (lines.length > maxC) o += `<text x="240" y="${y0 + 10 + maxC * lh - 2}" text-anchor="end" style="font-family:var(--font);font-weight:800;font-size:8px;fill:rgba(255,255,255,.72)">+${lines.length - maxC}</text>`;
        o += `<text x="140" y="400" text-anchor="middle" style="font-family:var(--font);font-weight:800;font-size:8px;letter-spacing:2.5px;fill:rgba(255,255,255,.72)">응답하라 1972 · MIX</text>`;
        return o;
      }
      // tape mode (1000×574)
      o += `<defs><linearGradient id="${u}bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c3}"/><stop offset=".52" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>
        <radialGradient id="${u}gl" cx=".5" cy=".25" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".26"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>`;
      o += `<rect width="1000" height="574" fill="url(#${u}bg)"/>`;
      o += `<rect width="1000" height="574" fill="url(#${u}gl)"/>`;
      for (let i = 0; i < 26; i++) o += `<circle cx="${(r() * 1000).toFixed(1)}" cy="${(r() * 574).toFixed(1)}" r="${(14 + r() * 80).toFixed(1)}" fill="#fff" opacity="${(0.03 + r() * 0.06).toFixed(2)}"/>`;
      o += `<text x="500" y="344" text-anchor="middle" style="font-family:var(--font-disp);font-weight:800;font-size:150px;letter-spacing:18px;fill:rgba(255,255,255,.10)">MIXTAPE</text>`;
      // 벌호 목록 1. 2. 3. … (앨범아트 없이도 라벨에 수록곡이 보이게)
      const maxT = Math.min(lines.length, 4);
      const bx = 360, by = 104, bw = 280, lh = 32;
      o += `<rect x="${bx}" y="${by}" width="${bw}" height="${maxT * lh + 34}" rx="14" fill="rgba(16,12,20,.62)" stroke="rgba(255,255,255,.28)" stroke-width="2"/>`;
      o += `<text x="${bx + 18}" y="${by + 25}" style="font-family:var(--font-disp);font-weight:800;font-size:18px;letter-spacing:4px;fill:rgba(255,255,255,.82)">SIDE A · ${lines.length} TRACKS</text>`;
      for (let i = 0; i < maxT; i++) {
        const ly = by + 54 + i * lh;
        o += `<text x="${bx + 20}" y="${ly}" style="font-family:var(--font);font-weight:800;font-size:22px;fill:${i === 0 ? '#ffd58a' : '#ffffff'}">${esc(lines[i])}</text>`;
      }
      if (lines.length > maxT) o += `<text x="${bx + bw - 14}" y="${by + 54 + (maxT - 1) * lh}" text-anchor="end" style="font-family:var(--font);font-weight:800;font-size:17px;fill:rgba(255,255,255,.86)">+${lines.length - maxT}</text>`;
      return o;
    }
  };

  // ── 테이프(가로) SVG: 아트워크 + 투명 셸 + 릴 + 타이틀 ──
  const PACK = { L0: 30, RM: 62 };
  function packR(progress, isLeft) {
    const p = clamp(progress, 0, 1), frac = isLeft ? (1 - p) : p;
    return Math.sqrt(PACK.L0 * PACK.L0 + frac * (PACK.RM * PACK.RM - PACK.L0 * PACK.L0));
  }
  function reelGroup(cls, cx, cy, R) {
    let teeth = '';
    const n = 16;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const x1 = cx + Math.cos(a) * (R - 5), y1 = cy + Math.sin(a) * (R - 5);
      teeth += `<rect x="${(x1 - 5).toFixed(1)}" y="${(y1 - 4.2).toFixed(1)}" width="10" height="8.4" rx="2.2" fill="#f4f2ec" stroke="rgba(104,102,96,.55)" stroke-width="1.2" transform="rotate(${(a * 180 / Math.PI + 90).toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)})"/>`;
    }
    let holes = '';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.26;
      const hx = cx + Math.cos(a) * R * 0.52, hy = cy + Math.sin(a) * R * 0.52;
      holes += `<rect x="${(hx - R * 0.115).toFixed(1)}" y="${(hy - R * 0.19).toFixed(1)}" width="${(R * 0.23).toFixed(1)}" height="${(R * 0.38).toFixed(1)}" rx="${(R * 0.08).toFixed(1)}" fill="rgba(20,16,16,.58)" stroke="rgba(255,255,255,.4)" stroke-width="1.2" transform="rotate(${(a * 180 / Math.PI + 90).toFixed(1)} ${hx.toFixed(1)} ${hy.toFixed(1)})"/>`;
    }
    return `<g class="reel ${cls}" style="transform-origin:${cx}px ${cy}px">
      <circle cx="${cx}" cy="${cy}" r="${R}" fill="rgba(18,14,12,.32)"/>
      ${teeth}
      <circle cx="${cx}" cy="${cy}" r="${R - 7}" fill="url(#gReelBody)" stroke="rgba(96,94,88,.6)" stroke-width="2"/>
      <circle cx="${cx}" cy="${cy}" r="${(R * 0.76).toFixed(1)}" fill="none" stroke="rgba(104,102,96,.55)" stroke-width="2"/>
      ${holes}
      <circle cx="${cx}" cy="${cy}" r="${(R * 0.36).toFixed(1)}" fill="url(#gReelHub)" stroke="rgba(244,244,240,.8)" stroke-width="2.5"/>
      <circle cx="${cx}" cy="${cy}" r="${(R * 0.2).toFixed(1)}" fill="#0b0b0d" stroke="rgba(206,206,202,.45)" stroke-width="1.5"/>
      <circle cx="${(cx - R * 0.1).toFixed(1)}" cy="${(cy - R * 0.1).toFixed(1)}" r="${(R * 0.045).toFixed(1)}" fill="rgba(226,226,224,.82)"/>
      <circle cx="${(cx + R * 0.1).toFixed(1)}" cy="${(cy + R * 0.08).toFixed(1)}" r="${(R * 0.045).toFixed(1)}" fill="rgba(226,226,224,.82)"/>
    </g>`;
  }

  // 라벨 스타일별 제목 밴드
  function labelBandSVG(uid, ls) {
    if (ls === 'retro') {
      return `<g><rect class="ls-band" x="96" y="368" width="808" height="108" rx="16" fill="#f6e7ca" stroke="#b3915f" stroke-width="3"/><rect x="106" y="378" width="788" height="88" rx="10" fill="none" stroke="rgba(150,110,64,.45)" stroke-width="2"/></g>`;
    }
    if (ls === 'sunset') {
      return `<defs><linearGradient id="${uid}ls" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ff7a3c"/><stop offset=".5" stop-color="#ff4f6e"/><stop offset="1" stop-color="#ff9a3c"/></linearGradient></defs><g><rect class="ls-band" x="96" y="368" width="808" height="108" rx="16" fill="url(#${uid}ls)" stroke="rgba(255,255,255,.55)" stroke-width="3"/></g>`;
    }
    if (ls === 'mono') {
      return `<g><rect class="ls-band" x="96" y="370" width="808" height="104" rx="20" fill="rgba(10,11,14,.93)" stroke="rgba(255,255,255,.55)" stroke-width="3"/></g>`;
    }
    if (ls === 'neon') {
      return `<defs><linearGradient id="${uid}ls" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3b0f78"/><stop offset=".5" stop-color="#7b1fa8"/><stop offset="1" stop-color="#1b2a8a"/></linearGradient></defs><g><rect class="ls-band" x="96" y="368" width="808" height="108" rx="16" fill="url(#${uid}ls)" stroke="#ff7ae0" stroke-width="3"/></g>`;
    }
    return '';
  }

  function cassetteSVG(track, opts) {
    opts = opts || {};
    const lab = labelOf(track);
    const uid = 'tp' + (++uidSeq);
    const rnd = makeRng((track.seed || 1) + 1.37);
    const p = clamp(opts.progress == null ? 0 : opts.progress, 0, 1);
    const isMix = track.kind === 'playlist';
    const mixList = isMix ? listOfItem(track) : null;
    const mixLines = isMix ? mixList.map((t, i) => `${i + 1}. ${labelOf(t).title}`) : null;
    const artFn = ART[track.art] || (isMix ? ART.mixtape : ART.breathe);
    const art = track.coverUrl ? imgArt(track.coverUrl, { w: 1000, h: 574, uid, mode: 'tape' })
      : artFn({ title: lab.title, artist: track.artist, w: 1000, h: 574, rnd, uid, mode: 'tape', seed: track.seed, mixLines });
    const RL = packR(p, true).toFixed(1), RR = packR(p, false).toFixed(1);
    const title = lab.title;
    const tFs = fitFs(title, 700, 58, 22);
    // 한 줄 메모 · 날짜 태그
    const memoStr = [lab.memo, lab.date].filter(Boolean).join(' · ');
    let memoTag = '';
    if (memoStr) {
      const mfs = fitFs(memoStr, 400, 30, 16);
      const mw = Math.min(470, Math.max(130, unitsOf(memoStr) * mfs + 58));
      memoTag = `<g><rect x="${(500 - mw / 2).toFixed(1)}" y="42" width="${mw.toFixed(1)}" height="48" rx="24" fill="rgba(10,12,16,.54)" stroke="rgba(255,255,255,.42)" stroke-width="2"/>` +
        `<text x="500" y="76" text-anchor="middle" class="tp-memo-txt" style="font-size:${mfs.toFixed(1)}px;fill:#ffffff">${esc(memoStr)}</text></g>`;
    }
    // 믹스테이프 표시(테이프 라벨은 아트의 번호 목록이 이미 MIXTAPE·트랙 수를 보여 준다)
    const mixBadge = '';
    // 릴 주변 그립 홈
    let grips = '';
    for (let i = 0; i < 11; i++) {
      const y = 180 + i * 19;
      grips += `<rect x="28" y="${y}" width="16" height="9" rx="4" fill="rgba(255,255,255,.42)" stroke="rgba(60,66,74,.35)" stroke-width="1"/><rect x="956" y="${y}" width="16" height="9" rx="4" fill="rgba(255,255,255,.42)" stroke="rgba(60,66,74,.35)" stroke-width="1"/>`;
    }
    let holes = '';
    [268, 356, 444, 532, 620, 708].forEach(x => { holes += `<rect x="${x}" y="524" width="24" height="11" rx="5.5" fill="rgba(14,12,12,.55)" stroke="rgba(255,255,255,.5)" stroke-width="1.4"/>`; });
    const band = labelBandSVG(uid, lab.labelStyle);
    return `<svg class="tape-svg" viewBox="0 0 1000 574" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice" data-ls="${lab.labelStyle}" data-case="${lab.caseStyle}" data-mix="${isMix ? '1' : '0'}" aria-hidden="true">
      <defs><clipPath id="${uid}clip"><rect x="4" y="4" width="992" height="566" rx="30"/></clipPath></defs>
      <g clip-path="url(#${uid}clip)">
        ${art}
        <!-- 테이프 팩 -->
        <circle class="pack pack-l" cx="287" cy="255" r="${RL}" fill="url(#gPack)" stroke="rgba(255,255,255,.28)" stroke-width="2"/>
        <circle class="pack pack-r" cx="716" cy="255" r="${RR}" fill="url(#gPack)" stroke="rgba(255,255,255,.28)" stroke-width="2"/>
        <!-- 가는 스트립 (허브 사이) -->
        <line x1="350" y1="255" x2="652" y2="255" stroke="rgba(255,255,255,.38)" stroke-width="2"/>
        ${reelGroup('reel-l', 287, 255, 64)}
        ${reelGroup('reel-r', 716, 255, 64)}
      </g>
      <!-- 투명 셸 오버레이 -->
      <g clip-path="url(#${uid}clip)">
        <rect x="4" y="4" width="992" height="566" fill="url(#gShellShade)"/>
        <path d="M80 4 L240 4 L60 570 L-100 570 Z" fill="rgba(255,255,255,.10)"/>
        <path d="M420 4 L470 4 L300 570 L250 570 Z" fill="rgba(255,255,255,.06)"/>
        <path d="M700 4 L860 4 L680 570 L520 570 Z" fill="rgba(255,255,255,.07)"/>
        ${grips}
        <!-- 상단 각인 -->
        <text x="88" y="80" class="tp-label" style="font-size:36px;letter-spacing:1.5px;filter:drop-shadow(1px 2px 1px rgba(20,14,12,.7))">DITTA CASS</text>
        <text x="916" y="80" text-anchor="end" class="tp-label" style="font-size:36px;letter-spacing:2px;filter:drop-shadow(1px 2px 1px rgba(20,14,12,.7))">XMAS 60</text>
        ${memoTag}
        ${mixBadge}
        <!-- 라벨 스타일 밴드 -->
        ${band}
        <!-- 곡 제목 -->
        <text x="500" y="436" text-anchor="middle" class="tp-title" style="font-size:${tFs.toFixed(1)}px;letter-spacing:.5px;filter:drop-shadow(0 2px 3px rgba(20,14,12,.55))">${esc(title)}</text>
        <!-- 하단 각인 -->
        <text x="96" y="486" class="tp-sub" style="font-size:20px">NORMAL POSITION</text>
        <text x="916" y="486" text-anchor="end" class="tp-sub" style="font-size:20px">DITTA · COMPACT</text>
        <!-- 하단 홀 · 노치 -->
        ${holes}
        <path d="M430 546 H570 L592 566 H408 Z" fill="rgba(12,10,10,.78)" stroke="rgba(255,255,255,.45)" stroke-width="1.5"/>
      </g>
      <!-- 셸 테두리 -->
      <rect class="shell-frame" x="6" y="6" width="988" height="562" rx="28" fill="none" stroke="rgba(255,255,255,.62)" stroke-width="5"/>
      <rect x="10" y="10" width="980" height="554" rx="25" fill="none" stroke="rgba(30,34,40,.32)" stroke-width="2"/>
      <rect x="2.6" y="2.6" width="994.8" height="568.8" rx="31" fill="none" stroke="rgba(255,255,255,.5)" stroke-width="2"/>
      <rect x="4" y="4" width="992" height="566" rx="30" fill="url(#gGloss)" opacity=".4"/>
    </svg>`;
  }

  function coverSVG(track, opts) {
    opts = opts || {};
    const lab = labelOf(track);
    const uid = 'cv' + (++uidSeq);
    const rnd = makeRng((track.seed || 1) + 0.53);
    const isMix = track.kind === 'playlist';
    const mixList = isMix ? listOfItem(track) : null;
    const mixLines = isMix ? mixList.map((t, i) => `${i + 1}. ${labelOf(t).title}`) : null;
    const artFn = ART[track.art] || (isMix ? ART.mixtape : ART.breathe);
    const inner = track.coverUrl ? imgArt(track.coverUrl, { w: 280, h: 430, uid, mode: 'cover' })
      : artFn({ title: lab.title, artist: track.artist, w: 280, h: 430, rnd, uid, mode: 'cover', seed: track.seed, mixLines });
    const memoStr = [lab.memo, lab.date].filter(Boolean).join(' · ');
    const mixBadge = isMix
      ? `<g><rect x="10" y="10" width="86" height="22" rx="11" fill="rgba(18,14,20,.74)" stroke="rgba(255,255,255,.5)" stroke-width="1"/><text x="53" y="25" text-anchor="middle" class="cv-badge" style="font-size:8.5px;letter-spacing:1.1px;fill:#ffd58a">MIX · ${mixList.length}곡</text></g>`
      : '';
    const memoTag = memoStr
      ? `<g><rect x="14" y="386" width="252" height="27" rx="8" fill="rgba(16,14,18,.68)" stroke="rgba(255,255,255,.36)" stroke-width="1"/><text x="140" y="404" text-anchor="middle" class="tp-memo-txt" style="font-size:${fitFs(memoStr, 222, 12.5, 8).toFixed(1)}px;fill:#ffffff">${esc(memoStr)}</text></g>`
      : '';
    return `<svg class="cover-svg" data-ls="${lab.labelStyle}" data-case="${lab.caseStyle}" data-mix="${isMix ? '1' : '0'}" viewBox="0 0 280 430" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      ${inner}
      ${mixBadge}
      ${memoTag}
      <rect x="0" y="0" width="280" height="430" fill="url(#gGloss)" opacity=".45"/>
      <rect x="0.5" y="0.5" width="279" height="429" fill="none" stroke="rgba(255,255,255,.22)" stroke-width="1"/>
    </svg>`;
  }

  // 케이스 속지(INDEX 카드) — 곡 정보 · 메모 · 날짜 · 번호 수록곡 목록
  function indexCardHTML(track) {
    const lab = labelOf(track);
    const isMix = track.kind === 'playlist';
    let body = '';
    if (isMix) {
      const list = listOfItem(track);
      body += `<div class="ic-meta">MIXTAPE · ${list.length} TRACKS · SIDE A</div>`;
      body += `<div class="ic-list">${list.length ? list.map((t, i) => `<b>${i + 1}. ${esc(labelOf(t).title)}${t.artist ? ' — ' + esc(t.artist) : ''}</b>`).join('') : '<b>빈 테이프</b>'}</div>`;
    } else {
      const dur = fmtTime(track.durationMs || 0);
      body += `<div class="ic-artist">${esc(track.artist || '')}</div>`;
      body += `<div class="ic-meta">${esc(track.album || '응답하라 1972')} · ${dur}</div>`;
      if (lab.memo || lab.date) body += `<div class="ic-memo">${esc([lab.memo, lab.date].filter(Boolean).join(' · '))}</div>`;
      const ly = getLyricsInfo(track);
      if (ly.lines && ly.lines.length) {
        const first = ly.lines.find(l => l.text);
        if (first) body += `<div class="ic-ly-snip">♪ ${esc(first.text)}</div>`;
      }
    }
    if (isMix && (lab.memo || lab.date)) body = `<div class="ic-memo">${esc([lab.memo, lab.date].filter(Boolean).join(' · '))}</div>` + body;
    return `<div class="index-card">
      <div class="ic-top"><span>응답하라 1972</span><span>INDEX</span></div>
      <div class="ic-title">${esc(lab.title)}</div>
      ${body}
      <div class="ic-bars"></div>
      <div class="ic-foot"><span>DITTA CASS</span><span>${esc(lab.date || 'SIDE A')}</span></div>
    </div>`;
  }

  // ──────────────────────────── DOM 참조 ────────────────────────────
  const app = $('#app');
  const stageEl = $('#stage');
  const railEl = $('#shelf-rail');
  const shelfStageEl = $('#shelf-stage');
  const reflEl = $('#shelf-refl');
  const reflArtEl = $('#shelf-refl-art');
  const bayEl = $('#bay');
  const bayTape = $('#bay-tape');
  const door = $('#door');
  const flyEl = $('#fly');
  const btnPlay = $('#btn-play');
  const btnStop = $('#btn-stop');
  const btnRew = $('#btn-rew');
  const btnFf = $('#btn-ff');
  const btnEject = $('#btn-eject');
  const btnPower = $('#btn-power');
  const bezelEl = $('#keys-bezel');
  const vfdEl = $('#vfd');
  const emitEl = $('#vfd-emit');
  const flashEl = $('#vfd-flash');
  const titleClipEl = $('#vfd-title-clip');
  const titleTrackEl = $('#vfd-title-track');
  const artistEl = $('#vfd-artist');
  const countEl = $('#vfd-count');
  const eqEl = $('#vfd-eq');
  const settingsEl = $('#settings');
  const labelInputEl = $('#label-input');
  const modalEl = $('#modal');
  const jewelEl = $('#jewel');
  const toastEl = $('#toast');
  const timeEl = $('#vfd-time');
  const fileInputEl = $('#file-input');
  const tapeInputEl = $('#tape-input');
  const lrcInputEl = $('#lrc-input');
  const addBtnEl = $('#btn-add');
  const labelMemoEl = $('#label-memo');
  const labelDateEl = $('#label-date');
  const lyricChipEl = $('#lyric-chip');
  const lyricChipTxtEl = $('#lyric-chip-txt');
  const plEditorEl = $('#pl-editor');
  const caseMemoEl = $('#case-memo');
  const caseDateEl = $('#case-date');
  const caseLyricsEl = $('#case-lyrics');

  // ── 선반 아이템 · 믹스테이프(플레이리스트) 해석 ──
  function listOfItem(item) {
    if (!item) return [];
    if (item.kind === 'playlist') {
      return (item.trackIds || []).map(id => state.baseTracks.find(t => t.id === id)).filter(Boolean);
    }
    return [item];
  }
  function shelfItem(idx) { return state.tracks[idx] || null; }
  function currentItem() { return state.tracks[state.deck.idx] || null; }
  function playableOf(item, subIdx) {
    if (!item) return null;
    if (item.kind === 'playlist') {
      const list = listOfItem(item);
      return list[clamp(subIdx || 0, 0, Math.max(0, list.length - 1))] || null;
    }
    return item;
  }
  function composeTracks() {
    const pls = (state.playlists || []).map(p => Object.assign({ kind: 'playlist', artist: p.artist || '믹스테이프', demo: false, user: true, spine: p.spine || '#ece5f6', spineInk: p.spineInk || '#423a66', shelfProgress: 0.3, seed: p.seed || 3.3, art: 'mixtape' }, p));
    if (state.native) {
      state.tracks = pls.concat(state.baseTracks);
    } else {
      state.baseTracks = state.userTracks.concat(state.demoTracks);
      state.tracks = pls.concat(state.baseTracks);
    }
  }
  function findShelfIdxById(id) { return state.tracks.findIndex(t => t.id === id); }
  function baseById(id) { return state.baseTracks.find(t => t.id === id) || null; }

  // ──────────────────────────── 스테이지 스케일 (모든 화면 크기에 맞춤) ────────────────────────────
  function fitStage() {
    const s = Math.min(window.innerWidth / 390, window.innerHeight / 844);
    document.documentElement.style.setProperty('--s', String(Math.max(0.2, s)));
  }
  function stRect(el) {
    const r = el.getBoundingClientRect(), sr = stageEl.getBoundingClientRect();
    const s = sr.width / 390 || 1;
    return { left: (r.left - sr.left) / s, top: (r.top - sr.top) / s, width: r.width / s, height: r.height / s };
  }

  // ──────────────────────────── 라벨 색 견본 ────────────────────────────
  function renderSwatches() {
    const wrap = $('#swatches'); if (!wrap) return;
    wrap.innerHTML = PALETTE_KEYS.map(k => {
      const p = PALETTE[k];
      return `<button class="swatch" type="button" data-color="${k}" aria-label="${esc(p.name)}" title="${esc(p.name)}" style="background:linear-gradient(135deg, ${p.spine} 0%, ${p.band} 100%)"></button>`;
    }).join('');
  }

  // ════════════════════════════════════════════════════════════════════
  //  VFD 도트 매트릭스 컨트롤러 (셀 점등 · 마퀴 · 카운터 팝 · 이퀄라이저 · 전원 잔상)
  // ════════════════════════════════════════════════════════════════════
  const VFD = {
    token: 0, cur: { title: '', artist: '', count: '' }, pendingPop: false,
    bars: [], eqAmp: 0.14, eqNoise: new Array(18).fill(0.5), noiseT: 0,
    marquee: { active: false, x: 0, len: 0, speed: 24 }
  };
  const EQ_N = 18, EQ_DOT = 2.4, EQ_MAX = 8;

  function initEq() {
    if (!eqEl) return;
    eqEl.innerHTML = new Array(EQ_N).fill('<i></i>').join('');
    VFD.bars = Array.from(eqEl.children);
  }
  function cellHtml(str) {
    return Array.from(String(str)).map(ch => ch === ' '
      ? '<span class="vfd-cell vfd-cell--sp"> </span>'
      : `<span class="vfd-cell">${esc(ch)}</span>`).join('');
  }
  const CELL_KF = [{ opacity: 0 }, { opacity: 0.95, offset: 0.3 }, { opacity: 0.12, offset: 0.52 }, { opacity: 1 }];

  function vfdFlash(power, dur) {
    try {
      flashEl.animate([
        { opacity: 0 }, { opacity: power, offset: 0.16 }, { opacity: power * 0.38, offset: 0.5 }, { opacity: 0 }
      ], { duration: dur || 640, easing: 'ease-out' });
    } catch (e) {}
  }

  function vfdApply(title, artistLine, countText, animate, popCount) {
    VFD.cur = { title, artist: artistLine, count: countText };
    const clipW = titleClipEl.clientWidth || 290;
    // 제목이 창 폭을 넘지 않으면 글자를 줄여 한 줄에 꽉 차게 (너무 길면 24px로 마퀴)
    const units = Math.max(0.5, unitsOf(title));
    const fitPx = (clipW - 8) / units;
    const tFs = fitPx >= 21 ? Math.max(21, Math.min(31, fitPx)) : 24;
    titleTrackEl.innerHTML = `<span class="vfd-copy vfd-copy--a" id="vfdCopyA" style="font-size:${tFs.toFixed(1)}px">${cellHtml(title)}</span><span class="vfd-copy vfd-copy--b" id="vfdCopyB" style="font-size:${tFs.toFixed(1)}px">${cellHtml(title)}</span>`;
    artistEl.innerHTML = cellHtml(artistLine);
    artistEl.style.fontSize = '15px';
    // flex가 배정한 실제 폭 기준으로 글자 크기를 줄여 카운터·시간과 절대 겹치지 않게
    const avail = artistEl.clientWidth || 120;
    const aw = artistEl.scrollWidth || 0;
    if (aw > avail + 1) artistEl.style.fontSize = Math.max(9.5, (15 * avail / aw)).toFixed(1) + 'px';
    countEl.innerHTML = cellHtml(countText);
    const copyA = $('#vfdCopyA'), copyB = $('#vfdCopyB');
    // 마퀴 측정
    const padA = parseFloat(getComputedStyle(copyA).paddingRight) || 0;
    const textW = copyA.offsetWidth - padA;
    const over = textW > clipW - 3;
    VFD.marquee.active = over; VFD.marquee.x = 0;
    if (over) {
      const gap = 34;
      copyA.style.paddingRight = gap + 'px'; copyB.style.paddingRight = gap + 'px';
      copyB.style.display = '';
      VFD.marquee.len = textW + gap;
      VFD.marquee.speed = 26;
    } else {
      copyA.style.paddingRight = '0px';
      copyB.style.display = 'none';
    }
    titleTrackEl.style.transform = 'translate3d(0,0,0)';
    const aCells = Array.from(copyA.querySelectorAll('.vfd-cell'));
    const bCells = Array.from(copyB.querySelectorAll('.vfd-cell'));
    bCells.forEach(c => { c.style.opacity = '1'; });
    if (animate && !reduceMotion()) {
      let delay = 0;
      for (const c of aCells) {
        try { c.animate(CELL_KF, { duration: 300, delay, easing: 'linear', fill: 'backwards' }); } catch (e) {}
        delay += 26;
      }
      const row2 = Math.min(delay + 26, 520);
      let d2 = row2;
      for (const c of artistEl.querySelectorAll('.vfd-cell')) {
        try { c.animate(CELL_KF, { duration: 260, delay: d2, easing: 'linear', fill: 'backwards' }); } catch (e) {}
        d2 += 22;
      }
      d2 = row2 + 50;
      for (const c of countEl.querySelectorAll('.vfd-cell')) {
        try { c.animate(CELL_KF, { duration: 260, delay: d2, easing: 'linear', fill: 'backwards' }); } catch (e) {}
        d2 += 20;
      }
      vfdFlash(0.95, 640);
      if (popCount) {
        try {
          countEl.animate([
            { transform: 'translateY(1.6px) scale(1.26)' },
            { transform: 'translateY(-1px) scale(0.93)', offset: 0.55 },
            { transform: 'translateY(0) scale(1)' }
          ], { duration: 360, delay: row2 + 40, easing: 'cubic-bezier(.3,1.6,.5,1)', fill: 'backwards' });
        } catch (e) {}
      }
    }
  }

  function vfdShow(title, artistLine, countText, opts) {
    opts = opts || {};
    const animate = opts.animate !== false && state.power;
    VFD.token++;
    const tok = VFD.token;
    const pop = VFD.cur.count !== countText && !!VFD.cur.count;
    const hasOld = !!(VFD.cur.title || VFD.cur.artist || VFD.cur.count);
    const apply = () => { if (tok !== VFD.token) return; vfdApply(title, artistLine, countText, animate, pop); };
    if (animate && hasOld && !opts.instantSwap && !reduceMotion()) {
      const cells = $$('.vfd-cell', emitEl);
      cells.forEach((c, i) => {
        try { c.animate([{ opacity: 1 }, { opacity: 0.4, offset: 0.4 }, { opacity: 0 }], { duration: 120, delay: Math.min(70, i * 2), easing: 'ease-in', fill: 'forwards' }); }
        catch (e) { c.style.opacity = '0'; }
      });
      setTimeout(apply, 140);
    } else apply();
  }

  function showTrackVfd(idx, opts) {
    const item = state.tracks[idx]; if (!item) return;
    const dk = state.deck;
    if (item.kind === 'playlist') {
      const list = listOfItem(item);
      if (!list.length) { vfdShow(labelOf(item).title, '믹스테이프', '00 / 00', opts); return; }
      const si = clamp(dk.subIdx || 0, 0, list.length - 1);
      const playable = list[si];
      vfdShow(labelOf(playable).title, (playable.artist || '') + ' |', pad2(si + 1) + ' / ' + pad2(list.length), opts);
      return;
    }
    const lab = labelOf(item), n = state.tracks.length;
    vfdShow(lab.title, (item.artist || '') + ' |', pad2(idx + 1) + ' / ' + pad2(n), opts);
  }
  function showEmptyVfd(opts) {
    const n = state.tracks.length;
    if (timeEl) { timeEl.textContent = ''; lastTimeTxt = ''; }
    vfdShow('NO TAPE', '응답하라 1972', '-- / ' + pad2(n), opts);
  }
  function refreshVfd(animate) {
    if (!state.power) return;
    const dk = state.deck;
    if (dk.loaded) showTrackVfd(dk.idx, { animate: animate !== false, instantSwap: true });
    else showEmptyVfd({ animate: animate !== false, instantSwap: true });
  }

  // VFD 하단 오른쪽 재생 시간 (재생 중 흘러가는 경과 시간 m:ss)
  let lastTimeTxt = null;
  function fmtTime(ms) {
    const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    return Math.floor(total / 60) + ':' + pad2(total % 60);
  }
  function updateVfdTime(force) {
    if (!timeEl) return;
    const dk = state.deck;
    let txt = '';
    if (state.power && dk.loaded) {
      const pos = dk.status === 'stopped' ? 0 : clamp(dk.position || 0, 0, dk.duration || (dk.position || 0));
      txt = fmtTime(pos);
    }
    if (force || txt !== lastTimeTxt) { lastTimeTxt = txt; timeEl.textContent = txt; }
  }

  function vfdStep(now, dt) {
    // 마퀴
    if (VFD.marquee.active && VFD.marquee.len > 0) {
      VFD.marquee.x += VFD.marquee.speed * dt;
      if (VFD.marquee.x >= VFD.marquee.len) VFD.marquee.x -= VFD.marquee.len;
      titleTrackEl.style.transform = `translate3d(${(-VFD.marquee.x).toFixed(2)}px,0,0)`;
    }
    // 이퀄라이저
    VFD.noiseT += dt;
    if (VFD.noiseT > 0.105) {
      VFD.noiseT = 0;
      for (let i = 0; i < EQ_N; i++) VFD.eqNoise[i] = clamp(VFD.eqNoise[i] + (Math.random() - 0.5) * 1.05, 0, 1);
    }
    const dk = state.deck;
    let target = 0.16;
    if (state.power) {
      if (dk.loaded && dk.status === 'playing') {
        const cur = currentTrack();
        let lvl = null;
        if (cur && cur.native) {
          const nl = state.nativeLevel;
          if (nl && (performance.now() - nl.t) < 420) lvl = Math.max(nl.l, nl.r);
        } else if (cur && cur.url) {
          lvl = audioEngine.level();
        }
        target = lvl == null ? 1 : clamp(0.14 + lvl * 1.45, 0.08, 1);
      } else if (dk.loaded && (dk.status === 'ff' || dk.status === 'rw')) target = 0.5;
    } else target = 0.05;
    if (target > VFD.eqAmp) VFD.eqAmp += (target - VFD.eqAmp) * (1 - Math.exp(-dt * 15));
    else VFD.eqAmp += (target - VFD.eqAmp) * (1 - Math.exp(-dt * 2.4));
    const t = now / 1000;
    const bars = VFD.bars;
    for (let i = 0; i < bars.length; i++) {
      const bar = bars[i];
      const w1 = 0.5 + 0.5 * Math.sin(t * (3.2 + (i % 5) * 0.7) + i * 1.37);
      const w2 = 0.5 + 0.5 * Math.sin(t * (7.1 + (i % 3) * 1.3) + i * 2.31);
      const n = VFD.eqNoise[i];
      const arch = 0.70 + 0.30 * Math.sin(((i + 0.5) / bars.length) * Math.PI);
      const level = VFD.eqAmp * (0.24 + 0.46 * w1 * (0.45 + 0.55 * n) + 0.30 * w2);
      let dots = Math.round(level * arch * EQ_MAX);
      if (VFD.eqAmp < 0.22) dots = Math.min(dots, (i % 3 === 1) ? 1 : 2);
      dots = clamp(dots, 0, EQ_MAX);
      bar.style.height = (dots * EQ_DOT) + 'px';
    }
  }

  // ════════════════════════════════════════════════════════════════════
  //  선반 (화이트 아크릴 · 세로 케이스 3D 회전)
  // ════════════════════════════════════════════════════════════════════
  const SHELF = {
    pos: 1, target: 1, vel: 0, pool: [], span: 2,
    C: 138, H: 179, spineW: 21, step: 120, cx: 179, baseY: 204,
    lift: 0, liftActive: false, dragging: false,
    lastPos: -999, lastLift: 0, base: -1, reflIdx: -1
  };

  function buildPool() {
    railEl.innerHTML = ''; SHELF.pool = [];
    for (let k = -SHELF.span; k <= SHELF.span; k++) {
      const el = document.createElement('div');
      el.className = 'case';
      el.innerHTML = '<div class="case-shadow"></div><div class="case-body"><div class="case-cover"></div><div class="case-spine"><span class="spine-txt"></span></div><div class="case-shade"></div></div>';
      railEl.appendChild(el);
      SHELF.pool.push({
        k, el, idx: null,
        cover: el.querySelector('.case-cover'),
        spine: el.querySelector('.case-spine'),
        spineTxt: el.querySelector('.spine-txt'),
        shade: el.querySelector('.case-shade'),
        dim: -1
      });
    }
  }

  function bindSlot(slot, idx) {
    const t = state.tracks[idx]; if (!t) return;
    slot.idx = idx;
    if (t.kind !== 'playlist' && t.native && !t.coverUrl) setTimeout(() => ensureNativeArt(t), 40);
    const lab = labelOf(t), sp = spineOf(t);
    slot.cover.innerHTML = coverSVG(t, { progress: t.shelfProgress == null ? 0.2 : t.shelfProgress });
    const spineStr = pad2(idx + 1) + ' · ' + lab.title.toUpperCase() + ' · ' + t.artist;
    slot.spineTxt.textContent = spineStr;
    slot.spineTxt.style.fontSize = spineStr.length > 34 ? '5px' : spineStr.length > 28 ? '5.6px' : spineStr.length > 23 ? '6.1px' : '6.6px';
    slot.el.style.setProperty('--dim', '0');
    slot.dim = 0;
    slot.spineTxt.style.textShadow = '';
    if (sp.custom) {
      slot.spine.style.background = `linear-gradient(90deg, #ffffff 0%, ${sp.bg} 18%, ${sp.bg} 58%, #ffffff 88%, #cfd1d3 100%)`;
      slot.spine.style.color = sp.ink;
    } else if (t.coverUrl) {
      // 사용자 음원: 스파인에도 곡 표지를 깔고 흰 글씨를 얹는다
      const safe = String(t.coverUrl).replace(/"/g, '%22');
      slot.spine.style.background = `linear-gradient(90deg, rgba(255,255,255,.35) 0%, rgba(255,255,255,0) 42%, rgba(0,0,0,.38) 100%), url("${safe}") center / cover no-repeat`;
      slot.spine.style.color = '#ffffff';
      slot.spineTxt.style.textShadow = '0 0 2px rgba(0,0,0,.9), 0 1px 1px rgba(0,0,0,.75)';
    } else {
      slot.spine.style.background = '';
      slot.spine.style.color = '';
    }
    slot.spineTxt.style.color = t.coverUrl && !sp.custom ? '#ffffff' : sp.ink;
    slot.el.dataset.idx = String(idx);
    slot.el.dataset.case = lab.caseStyle;
    slot.el.dataset.lstyle = lab.labelStyle;
  }

  function updateShelf(force) {
    if (!force && Math.abs(SHELF.pos - SHELF.lastPos) < 0.0004 && Math.abs(SHELF.lift - SHELF.lastLift) < 0.04) return;
    SHELF.lastPos = SHELF.pos; SHELF.lastLift = SHELF.lift;
    const n = state.tracks.length; if (!n) return;
    const base = Math.round(SHELF.pos);
    const { C, H, cx, baseY, step } = SHELF;
    for (const slot of SHELF.pool) {
      const i = base + slot.k;
      if (i < 0 || i >= n) { if (slot.el.style.display !== 'none') { slot.el.style.display = 'none'; slot.idx = null; slot.el.removeAttribute('data-idx'); } continue; }
      if (slot.el.style.display === 'none') slot.el.style.display = '';
      if (slot.idx !== i) bindSlot(slot, i);
      const d = i - SHELF.pos, ad = Math.abs(d), sgn = d < 0 ? -1 : 1;
      if (ad > 1.62) { slot.el.style.visibility = 'hidden'; continue; }
      if (slot.el.style.visibility === 'hidden') slot.el.style.visibility = '';
      const ax = ad <= 1 ? ad * step : step + (ad - 1) * step * 0.72;
      const x = sgn * ax;
      const rot = sgn * 46 * Math.min(ad, 1.1) + sgn * 8 * Math.max(0, ad - 1);
      let sc = 1 - 0.20 * Math.min(ad, 1) - 0.14 * Math.max(0, ad - 1);
      let z = ad <= 0.02 ? 0 : -40 * Math.min(ad, 2);
      let y = -17 * Math.min(ad, 1) - 12 * Math.max(0, ad - 1);
      if (ad < 0.5) {
        const kk = 1 - ad * 2;
        y += SHELF.lift * kk;
        z += Math.abs(SHELF.lift) * 0.16 * kk;
        sc *= 1 + Math.abs(SHELF.lift) * 0.0011 * kk;
      }
      slot.el.style.transform = `translate3d(${(cx - C / 2 + x).toFixed(2)}px, ${(baseY - H + y).toFixed(2)}px, ${z.toFixed(2)}px) rotateY(${rot.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
      const dim = clamp(ad * 0.15, 0, 0.36);
      if (Math.abs(slot.dim - dim) > 0.004) { slot.dim = dim; slot.shade.style.setProperty('--dim', dim.toFixed(3)); }
      slot.el.style.opacity = ad > 1.1 ? String(clamp(1.62 - ad, 0, 1) / 0.52) : '1';
    }
    const ci = clamp(base, 0, n - 1);
    if (ci !== SHELF.base || force) { SHELF.base = ci; updateShelfUI(); }
    const frac = Math.abs(SHELF.pos - Math.round(SHELF.pos));
    if (reflEl) reflEl.style.opacity = String(clamp(0.14 * (1 - frac * 1.1) * (1 - Math.min(1, Math.abs(SHELF.lift) / 130)), 0.015, 0.14));
  }

  function updateShelfUI() {
    const n = state.tracks.length; if (!n) return;
    const ci = clamp(Math.round(SHELF.pos), 0, n - 1);
    const t = state.tracks[ci]; if (!t) return;
    if (SHELF.reflIdx !== ci) {
      SHELF.reflIdx = ci;
      if (reflArtEl) reflArtEl.innerHTML = coverSVG(t, { progress: t.shelfProgress == null ? 0.2 : t.shelfProgress });
    }
    if (state.settingsOpen) renderEditor(true);
    const gear = $('#btn-settings');
    if (gear) gear.dataset.idx = String(ci);
  }

  function stepShelf(dt) {
    const n = state.tracks.length; if (!n) return;
    if (!SHELF.dragging) {
      const diff = SHELF.target - SHELF.pos;
      if (Math.abs(diff) > 0.0004 || Math.abs(SHELF.vel) > 0.004) {
        const K = 155, C = 2 * Math.sqrt(K);
        SHELF.vel += (diff * K - SHELF.vel * C) * dt;
        SHELF.pos += SHELF.vel * dt;
        if (SHELF.pos < -0.25) { SHELF.pos += (-0.25 - SHELF.pos) * Math.min(1, dt * 18); SHELF.vel *= 0.5; }
        if (SHELF.pos > n - 1 + 0.25) { SHELF.pos += (n - 1 + 0.25 - SHELF.pos) * Math.min(1, dt * 18); SHELF.vel *= 0.5; }
        if (Math.abs(SHELF.target - SHELF.pos) <= 0.0004 && Math.abs(SHELF.vel) <= 0.004) { SHELF.pos = SHELF.target; SHELF.vel = 0; }
      } else { SHELF.pos = SHELF.target; SHELF.vel = 0; }
    }
    if (!SHELF.liftActive && SHELF.lift !== 0) {
      SHELF.lift += (0 - SHELF.lift) * (1 - Math.exp(-dt * 15));
      if (Math.abs(SHELF.lift) < 0.4) SHELF.lift = 0;
    }
    updateShelf();
    maybeSyncDeck();
  }

  // ──────────────────────────── 선반 제스처 (가로 스크롤 · 위로 들어올려 삽입 · 탭) ────────────────────────────
  let shDrag = null;
  function onStageDown(e) {
    if (state.phase !== 'idle') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const caseEl = e.target.closest ? e.target.closest('.case') : null;
    shDrag = {
      pid: e.pointerId, x0: e.clientX, y0: e.clientY, lx: e.clientX, ly: e.clientY, lt: performance.now(),
      mode: null, pos0: SHELF.pos, velPx: 0, velPy: 0, lift0: SHELF.lift,
      idx: caseEl && caseEl.dataset.idx != null ? Number(caseEl.dataset.idx) : null,
      longFired: false, lp: null
    };
    // 선반 가운데 테이프를 길게 누르면 케이스 속지·편집 열기
    if (shDrag.idx != null && shDrag.idx === clamp(Math.round(SHELF.pos), 0, state.tracks.length - 1)) {
      const idx0 = shDrag.idx;
      shDrag.lp = setTimeout(() => {
        if (!shDrag || shDrag.mode || shDrag.longFired) return;
        if (state.phase !== 'idle') return;
        shDrag.longFired = true; shDrag.lp = null;
        vib(14); sfx.unlock(); sfx.click(0.5);
        openCase(idx0);
      }, 560);
    }
  }
  function cancelShelfLong() { if (shDrag && shDrag.lp) { clearTimeout(shDrag.lp); shDrag.lp = null; } }
  function onStageMove(e) {
    if (!shDrag || e.pointerId !== shDrag.pid) return false;
    const d = shDrag;
    const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    if (d.longFired) return false;
    if (!d.mode && (Math.abs(dx) > 7 || Math.abs(dy) > 7)) cancelShelfLong();
    if (!d.mode) {
      if (Math.abs(dx) > 8 && Math.abs(dx) >= Math.abs(dy)) {
        d.mode = 'scroll'; SHELF.dragging = true; SHELF.liftActive = false;
        try { shelfStageEl.setPointerCapture(e.pointerId); } catch (err) {}
      } else if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx) * 1.1) {
        const center = clamp(Math.round(SHELF.pos), 0, state.tracks.length - 1);
        if (d.idx === center) {
          d.mode = dy < 0 ? 'lift' : 'drop'; SHELF.liftActive = true;
          try { shelfStageEl.setPointerCapture(e.pointerId); } catch (err) {}
          sfx.unlock(); sfx.click(0.32); vib(6);
        } else { shDrag = null; return false; }
      } else return false;
    }
    if (e.cancelable) e.preventDefault();
    const now = performance.now();
    const dt = Math.max(1, now - d.lt);
    if (d.mode === 'scroll') {
      const unit = SHELF.step;
      const maxI = state.tracks.length - 1;
      let np = d.pos0 - dx / unit;
      if (np < 0) np = np * 0.25;
      if (np > maxI) np = maxI + (np - maxI) * 0.25;
      SHELF.pos = np; SHELF.target = np;
      d.velPx = d.velPx * 0.6 + ((e.clientX - d.lx) * 1000 / dt) * 0.4;
      SHELF.vel = clamp(-d.velPx / unit, -5, 5);
    } else if (d.mode === 'lift' || d.mode === 'drop') {
      const maxUp = 150, maxDown = 90;
      SHELF.lift = clamp(d.lift0 + dy, -maxUp, maxDown);
      d.velPy = d.velPy * 0.55 + ((e.clientY - d.ly) * 1000 / dt) * 0.45;
    }
    d.lx = e.clientX; d.ly = e.clientY; d.lt = now;
    return true;
  }
  function onStageUp(e) {
    if (!shDrag || e.pointerId !== shDrag.pid) return;
    cancelShelfLong();
    const d = shDrag; shDrag = null;
    if (d.longFired) return;
    const maxI = Math.max(0, state.tracks.length - 1);
    if (!d.mode) {
      if (d.idx != null) {
        const center = clamp(Math.round(SHELF.pos), 0, maxI);
        if (d.idx !== center) {
          sfx.unlock(); sfx.click(0.3);
          SHELF.vel = 0; SHELF.target = clamp(d.idx, 0, maxI);
        } else onCenterTap();
      }
      return;
    }
    if (d.mode === 'scroll') {
      SHELF.dragging = false;
      const unit = SHELF.step;
      const vIdx = -d.velPx / unit;
      let tgt;
      if (Math.abs(e.clientX - d.x0) < 7 && d.idx != null) tgt = d.idx;
      else tgt = Math.round(SHELF.pos + clamp(vIdx * 0.22, -2.5, 2.5));
      tgt = clamp(tgt, 0, maxI);
      if (tgt !== Math.round(SHELF.pos)) { sfx.unlock(); sfx.click(0.28); }
      SHELF.target = tgt;
      SHELF.vel = clamp(vIdx, -5, 5);
    } else if (d.mode === 'lift' || d.mode === 'drop') {
      SHELF.liftActive = false;
      const moved = Math.abs(SHELF.lift);
      const trig = Math.max(40, 52);
      if (!state.deck.loaded && state.power && (moved > trig || (Math.abs(d.velPy) > 480 && moved > 20))) {
        insertSequence(clamp(Math.round(SHELF.pos), 0, maxI));
      } else if (state.deck.loaded) {
        SHELF.lift = 0; sfx.unlock(); sfx.click(0.25);
      }
    }
  }
  function onCenterTap() {
    if (state.phase !== 'idle') return;
    const ci = clamp(Math.round(SHELF.pos), 0, state.tracks.length - 1);
    if (!state.deck.loaded) {
      if (!state.power) return;
      sfx.unlock();
      insertSequence(ci);
    } else if (state.deck.idx === ci) {
      if (!state.power) return;
      sfx.unlock(); sfx.click(0.7);
      togglePlay();
    } else {
      sfx.unlock(); sfx.click(0.3);
    }
  }

  // ════════════════════════════════════════════════════════════════════
  //  덱: 문 · 테이프 · 릴
  // ════════════════════════════════════════════════════════════════════
  const DOOR_OPEN_DEG = -28;
  let doorAnim = null;
  function openDoor() {
    try { if (doorAnim) doorAnim.cancel(); } catch (e) {}
    doorAnim = door.animate([
      { transform: 'rotateX(0deg)', opacity: 1, offset: 0 },
      { transform: `rotateX(${DOOR_OPEN_DEG}deg)`, opacity: 1, offset: 1 }
    ], { duration: 380, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'forwards' });
    return finished(doorAnim);
  }
  function closeDoor() {
    try { if (doorAnim) doorAnim.cancel(); } catch (e) {}
    doorAnim = door.animate([
      { transform: `rotateX(${DOOR_OPEN_DEG}deg)`, opacity: 1, offset: 0, easing: 'cubic-bezier(.45,.05,.25,1)' },
      { transform: 'rotateX(1.6deg)', opacity: 1, offset: 0.72, easing: 'cubic-bezier(.3,0,.3,1)' },
      { transform: 'rotateX(0deg)', opacity: 1, offset: 1 }
    ], { duration: 400, fill: 'forwards' });
    return finished(doorAnim);
  }

  function cacheBayEls() {
    const svg = bayTape.querySelector('.tape-svg');
    if (!svg) { state.deck.els = null; return; }
    state.deck.els = {
      svg,
      reelL: svg.querySelector('.reel-l'),
      reelR: svg.querySelector('.reel-r'),
      packsL: Array.from(svg.querySelectorAll('.pack-l')),
      packsR: Array.from(svg.querySelectorAll('.pack-r')),
      rL: packR(0, true), rR: packR(0, false)
    };
  }
  function setDeckContent(idx, progress) {
    const t = state.tracks[idx]; if (!t) return;
    if (t.kind !== 'playlist' && t.native && !t.coverUrl) setTimeout(() => ensureNativeArt(t), 40);
    const p = progress == null ? 0 : clamp(progress, 0, 1);
    bayTape.innerHTML = cassetteSVG(t, { progress: p });
    cacheBayEls();
    const b = state.deck.els;
    if (b) {
      if (b.reelL) b.reelL.style.transform = `rotate(${state.deck.angleL.toFixed(2)}deg)`;
      if (b.reelR) b.reelR.style.transform = `rotate(${state.deck.angleR.toFixed(2)}deg)`;
      b.rL = packR(p, true); b.rR = packR(p, false);
    }
  }
  function updateReels(dt) {
    const b = state.deck.els;
    if (!b || !state.deck.loaded) return;
    const dk = state.deck;
    const dur = dk.duration || 0;
    const p = dur > 0 ? clamp(dk.position / dur, 0, 1) : 0;
    const rL = packR(p, true), rR = packR(p, false);
    if (Math.abs(b.rL - rL) > 0.25) { b.rL = rL; b.packsL.forEach(c => c.setAttribute('r', rL.toFixed(1))); }
    if (Math.abs(b.rR - rR) > 0.25) { b.rR = rR; b.packsR.forEach(c => c.setAttribute('r', rR.toFixed(1))); }
    let spin = false, mult = 1, sign = -1;
    if (dk.status === 'playing') { spin = true; mult = 1; sign = -1; }
    else if (dk.status === 'ff') { spin = true; mult = 18; sign = -1; }
    else if (dk.status === 'rw') { spin = true; mult = 18; sign = 1; }
    if (spin) {
      // REW/FF는 일반 재생보다 훨씬 빠르게 정/역방향 회전. 일시정지·정지 즉시 멈춘다.
      dk.angleL = (dk.angleL + sign * mult * (7000 / Math.max(30, rL)) * dt) % 360;
      dk.angleR = (dk.angleR + sign * mult * (7000 / Math.max(30, rR)) * dt) % 360;
      if (b.reelL) b.reelL.style.transform = `rotate(${dk.angleL.toFixed(2)}deg)`;
      if (b.reelR) b.reelR.style.transform = `rotate(${dk.angleR.toFixed(2)}deg)`;
    }
    // 정지·일시정지로 들어가면 즉시 회전을 멈춘다
    dk.reelSpinning = spin;
  }

  // ──────────────────────────── 재생 상태 ────────────────────────────
  const DEMO_RATE = 1.0;
  const WIND_RATE = 18;
  let windCtx = null;
  let endAdvanceTimer = null;
  let seqToken = 0;
  let pendingSwap = null;

  function updateButtons() {
    const dk = state.deck;
    const playing = dk.loaded && dk.status === 'playing';
    btnPlay.classList.toggle('is-active', playing);
    btnPlay.setAttribute('aria-label', playing ? '일시정지' : '재생');
    btnRew.classList.toggle('is-on', dk.loaded && dk.status === 'rw');
    btnFf.classList.toggle('is-on', dk.loaded && dk.status === 'ff');
  }
  function currentTrack() { return playableOf(currentItem(), state.deck.subIdx || 0); }
  function isRealTrack(t) { return !!(t && (t.url || t.native)); }

  // ── 테이프 히스 · 취침 타이머 볼륨 ──
  function syncHiss() {
    const dk = state.deck;
    const want = !!(state.settings.hiss && state.power && dk.loaded && dk.status === 'playing');
    // 히스 설정이 꺼져 있으면 어떤 연속 발진·노이즈도 남기지 않는다
    if (!state.settings.hiss && windCtx) { try { sfx.windStop(true); } catch (e) {} }
    try {
      if (want) sfx.setHiss(true, Math.max(0.02, state.sleep.vol == null ? 1 : state.sleep.vol));
      else if (sfx.isHissOn()) sfx.setHiss(false);
    } catch (e) {}
  }
  function applyVolume(v) {
    v = clamp(Number(v), 0, 1);
    state.sleep.vol = v;
    try { audioEngine.setVolume(v); } catch (e) {}
    if (state.native && nativePlayer && typeof nativePlayer.setVolume === 'function') { try { nativePlayer.setVolume(v); } catch (e) {} }
    try { if (sfx.isHissOn()) sfx.setHiss(true, Math.max(0.02, v)); } catch (e) {}
  }
  function updateSleepUI() {
    $$('#sleep-seg .seg-opt').forEach(b => b.classList.toggle('is-sel', Number(b.dataset.min) === (state.sleep.min || 0)));
    const note = $('#sleep-note'); if (!note) return;
    if (state.sleep.endsAt > 0) {
      const rem = Math.max(0, state.sleep.endsAt - Date.now());
      const mm = Math.floor(rem / 60000), ss = Math.floor((rem % 60000) / 1000);
      note.textContent = state.sleep.min + '분 타이머 작동 중 · ' + mm + ':' + pad2(ss) + ' 남음 · 마지막 15초 동안 볼륨이 서서히 줄어요';
    } else {
      note.textContent = '끄면 정해진 시간 뒤 볼륨이 서서히 줄고 전원이 꺼져요.';
    }
  }
  function setSleepTimer(min) {
    min = Math.max(0, Number(min) || 0);
    state.sleep.min = min;
    state.sleep.endsAt = min > 0 ? Date.now() + min * 60000 : 0;
    if (!state.sleep.endsAt) applyVolume(1);
    updateSleepUI();
    toast(min > 0 ? ('취침 타이머 ' + min + '분 설정') : '취침 타이머를 껐어요');
  }
  let sleepUiTick = 0;
  function tickSleep(now) {
    const sl = state.sleep;
    if (!sl.endsAt) return;
    const rem = sl.endsAt - Date.now();
    if (rem <= 0) {
      sl.endsAt = 0; sl.min = 0;
      try { stopPlayback(); } catch (e) {}
      applyVolume(1);
      updateSleepUI();
      toast('취침 타이머 종료 · 전원을 껐어요');
      setTimeout(() => { if (state.power) setPower(false); }, 220);
      return;
    }
    const vol = rem <= 15000 ? Math.max(0.04, rem / 15000) : 1;
    if (Math.abs(vol - sl.vol) > 0.012) applyVolume(vol);
    if (now - sleepUiTick > 400) { sleepUiTick = now; if (state.settingsOpen) updateSleepUI(); }
  }

  function stopDeckSource() {
    const dk = state.deck;
    audioEngine.stop();
    if (state.native && nativePlayer) {
      try { if (dk.nativeStarted) nativePlayer.stop(); } catch (e) {}
    }
    dk.nativeStarted = null;
  }

  // 현재 선반 아이템(믹스테이프 포함)의 playable 트랙을 재생한다
  function startPlayable(playable, item, opts) {
    opts = opts || {};
    const dk = state.deck;
    if (!playable) { dk.status = 'stopped'; sfx.setMotor(false); updateButtons(); syncHiss(); return; }
    if (opts.reset) { dk.position = 0; dk.angleL = 0; dk.angleR = 0; }
    if (playable.url) {
      sfx.setNativePlayback(false);
      audioEngine.connect();
      audioEngine.setVolume(state.sleep.vol == null ? 1 : state.sleep.vol);
      const p = audioEngine.playTrack(playable, opts.reset ? 0 : dk.position / 1000);
      if (p && p.catch) p.catch(() => { dk.status = 'paused'; sfx.setMotor(false); updateButtons(); syncHiss(); });
      dk.status = 'playing'; dk.nativeStarted = null;
      sfx.setMotor(true);
    } else if (playable.native && nativePlayer) {
      sfx.setNativePlayback(true);
      try {
        if (typeof nativePlayer.setPlaybackOptions === 'function') nativePlayer.setPlaybackOptions(!!state.settings.shuffle, !!state.settings.repeatOne);
        if (item && item.kind === 'playlist') {
          const ids = listOfItem(item).filter(t => t.native).map(t => String(t.id));
          const si = clamp(dk.subIdx || 0, 0, Math.max(0, ids.length - 1));
          if (typeof nativePlayer.playQueue === 'function' && ids.length) { nativePlayer.playQueue(JSON.stringify(ids), si); }
          else nativePlayer.playTrack(playable.id);
          dk.nativeStarted = playable.id;
        } else if (opts.resume && dk.nativeStarted === playable.id) {
          nativePlayer.resume();
        } else {
          nativePlayer.playTrack(playable.id);
          dk.nativeStarted = playable.id;
        }
        if (typeof nativePlayer.setVolume === 'function') nativePlayer.setVolume(state.sleep.vol == null ? 1 : state.sleep.vol);
      } catch (e) {}
      dk.status = 'playing';
      sfx.setMotor(true);
    } else {
      sfx.setNativePlayback(false);
      dk.status = 'playing';
      sfx.setMotor(true);
    }
    updateButtons();
    syncHiss();
  }

  function beginPlay(reset) {
    const dk = state.deck; if (!dk.loaded || !state.power) return;
    const item = currentItem();
    const cur = currentTrack();
    if (!cur) return;
    if (reset) { dk.position = 0; dk.angleL = 0; dk.angleR = 0; }
    startPlayable(cur, item, { reset: !!reset, resume: !reset && dk.status === 'paused' });
  }
  function pausePlayback() {
    const dk = state.deck;
    if (dk.status !== 'playing') return;
    const cur = currentTrack();
    if (cur && cur.url) audioEngine.pause();
    else if (cur && cur.native && nativePlayer) { try { nativePlayer.pause(); } catch (e) {} }
    dk.status = 'paused';
    sfx.setNativePlayback(false);
    sfx.setMotor(false);
    syncHiss();
    updateButtons();
  }
  function stopPlayback() {
    const dk = state.deck;
    if (!dk.loaded) return;
    if (windCtx) { windCtx = null; sfx.windStop(true); }
    if (endAdvanceTimer) { clearTimeout(endAdvanceTimer); endAdvanceTimer = null; }
    const cur = currentTrack();
    if (cur && cur.url) { audioEngine.setRate(1); audioEngine.stop(); }
    if (cur && cur.native && nativePlayer && dk.nativeStarted) { try { nativePlayer.stop(); } catch (e) {} dk.nativeStarted = null; }
    dk.status = 'stopped'; dk.position = 0; dk.angleL = 0; dk.angleR = 0;
    sfx.setNativePlayback(false);
    sfx.setMotor(false);
    syncHiss();
    if (dk.els) {
      if (dk.els.reelL) dk.els.reelL.style.transform = 'rotate(0deg)';
      if (dk.els.reelR) dk.els.reelR.style.transform = 'rotate(0deg)';
    }
    updateButtons();
    updateVfdTime(true);
  }
  function onEnded() {
    const dk = state.deck;
    if (dk.status === 'ended') return;
    dk.status = 'ended';
    sfx.setNativePlayback(false);
    sfx.setMotor(false);
    sfx.click(0.9);
    syncHiss();
    updateButtons();
    const cur = currentTrack();
    const item = currentItem();
    if (item && cur && (cur.url || !state.native)) {
      const token = dk.idx + ':' + (dk.subIdx || 0) + ':' + cur.id;
      if (endAdvanceTimer) clearTimeout(endAdvanceTimer);
      endAdvanceTimer = setTimeout(() => {
        endAdvanceTimer = null;
        if (state.deck.status !== 'ended' || !state.power) return;
        if ((state.deck.idx + ':' + (state.deck.subIdx || 0) + ':' + (currentTrack() && currentTrack().id)) !== token) return;
        advanceAfterEnd();
      }, 620);
    }
  }
  function onAudioEnded() {
    const dk = state.deck;
    if (!dk.loaded) return;
    const cur = currentTrack();
    if (!cur || !cur.url || audioEngine.currentId !== cur.id) return;
    const dur = audioEngine.duration();
    if (dur > 0) dk.duration = dur * 1000;
    dk.position = dk.duration || dk.position;
    if (dk.status === 'playing' || dk.status === 'ff') onEnded();
  }
  function randOther(n, cur) { if (n <= 1) return 0; let r = cur, g = 0; while (r === cur && g++ < 30) r = Math.floor(Math.random() * n); return r; }
  function advanceAfterEnd() {
    if (state.phase !== 'idle' || !state.power) return;
    const dk = state.deck;
    const item = currentItem(); if (!item) return;
    if (state.settings.repeatOne) {
      // 한 곡 반복: 같은 테이프를 한 번 더 갈아 끼우듯 처음부터 다시 재생
      performSwap(dk.idx, { subIdx: dk.subIdx || 0, autoplay: true, keepItem: true });
      return;
    }
    if (item.kind === 'playlist') {
      const list = listOfItem(item); if (!list.length) return;
      const cur = clamp(dk.subIdx || 0, 0, list.length - 1);
      const next = state.settings.shuffle ? randOther(list.length, cur) : (cur + 1) % list.length;
      performSwap(dk.idx, { subIdx: next, autoplay: true, keepItem: true });
    } else {
      const n = state.tracks.length; if (n <= 0) return;
      const next = n === 1 ? 0 : (state.settings.shuffle ? randOther(n, dk.idx) : (dk.idx + 1) % n);
      SHELF.target = next;
      performSwap(next, { autoplay: true });
    }
  }
  function togglePlay() {
    if (state.phase !== 'idle' || !state.power) return;
    const dk = state.deck;
    if (!dk.loaded) {
      insertSequence(clamp(Math.round(SHELF.pos), 0, state.tracks.length - 1), { autoplay: true });
      return;
    }
    if (windCtx) endWindToPause();
    if (dk.status === 'playing') { pausePlayback(); return; }
    if (dk.status === 'paused') { beginPlay(false); return; }
    beginPlay(true);
  }
  function startWind(dir) {
    if (state.phase !== 'idle' || !state.deck.loaded || !state.power) return;
    if (windCtx) endWindToPause();
    const dk = state.deck;
    const cur = currentTrack();
    const prev = (dk.status === 'playing') ? 'playing' : 'paused';
    windCtx = { dir, p0: dk.position, t0: performance.now(), prev, rate: WIND_RATE, lastSeek: 0, pausedForWind: false };
    if (cur && cur.url) {
      if (dir === 'ff' && prev === 'playing') {
        windCtx.rate = 2;            // 홀드 빨리감기 = 2배속 재생
        audioEngine.setRate(2);
      } else {
        windCtx.pausedForWind = true; // 홀드 되감기·정지 중 빨리감기 = 탐색(18배속)
        audioEngine.pause();
      }
    } else if (cur && cur.native) {
      windCtx.pausedForWind = true;
      sfx.setNativePlayback(false);
      if (nativePlayer) { try { nativePlayer.pause(); } catch (e) {} }
    }
    dk.status = dir;
    sfx.setMotor(false);
    syncHiss();
    sfx.windStart(dir);
    updateButtons();
  }
  function endWindEdge() {
    if (!windCtx) return;
    const cur = currentTrack();
    if (cur && cur.url) {
      audioEngine.setRate(1);
      if (windCtx.pausedForWind) audioEngine.pause();
    }
    if (cur && cur.native && nativePlayer) { try { nativePlayer.seekTo(Math.round(state.deck.position)); } catch (e) {} }
    windCtx = null; sfx.windStop(); sfx.click(0.9);
    state.deck.status = 'paused'; sfx.setMotor(false); updateButtons();
  }
  function endWindToPause() {
    if (!windCtx) return;
    const cur = currentTrack();
    if (cur && cur.url) {
      audioEngine.setRate(1);
      audioEngine.seek(state.deck.position / 1000);
      audioEngine.pause();
    }
    if (cur && cur.native && nativePlayer) { try { nativePlayer.seekTo(Math.round(state.deck.position)); } catch (e) {} }
    windCtx = null; sfx.windStop();
    state.deck.status = 'paused'; sfx.setMotor(false); updateButtons();
  }
  function endWind() {
    if (!windCtx) return;
    const w = windCtx, dk = state.deck;
    const cur = currentTrack();
    const elapsed = performance.now() - w.t0;
    const dur = dk.duration || 0;
    const quick = elapsed < 190;
    if (quick) dk.position = clamp(w.p0 + (w.dir === 'ff' ? 5000 : -5000), 0, dur || w.p0);
    const canResume = (w.prev === 'playing') && (dur === 0 || dk.position < dur - 6) && state.power;
    if (cur && cur.native) sfx.setNativePlayback(canResume);
    windCtx = null;
    sfx.windStop();
    if (quick && !(cur && cur.native && canResume)) sfx.click(0.6);
    if (cur && cur.url) {
      audioEngine.setRate(1);
      audioEngine.seek(dk.position / 1000);
      if (canResume) {
        const p = audioEngine.play();
        if (p && p.catch) p.catch(() => {});
      } else audioEngine.pause();
    } else if (cur && cur.native && nativePlayer) {
      const ms = Math.round(dk.position);
      try {
        if (canResume) {
          if (dk.nativeStarted === cur.id) { nativePlayer.seekTo(ms); nativePlayer.resume(); }
          else { nativePlayer.playTrack(cur.id); dk.nativeStarted = cur.id; }
        } else {
          nativePlayer.seekTo(ms);
        }
      } catch (e) {}
    }
    dk.status = canResume ? 'playing' : 'paused';
    sfx.setMotor(canResume);
    syncHiss();
    updateButtons();
  }
  function tickDeck(now, dt) {
    const dk = state.deck;
    if (!dk.loaded) return;
    const cur = currentTrack();
    if (!cur) return;
    const real = isRealTrack(cur);
    if (windCtx) {
      const dir = windCtx.dir === 'ff' ? 1 : -1;
      const dur = dk.duration || 0;
      const np = clamp(windCtx.p0 + dir * (now - windCtx.t0) * windCtx.rate, 0, dur);
      dk.position = np;
      if (real && now - (windCtx.lastSeek || 0) > 120) {
        windCtx.lastSeek = now;
        if (cur.url && windCtx.pausedForWind) { try { audioEngine.seek(np / 1000); } catch (e) {} }
        if (cur.native && nativePlayer) { try { nativePlayer.seekTo(Math.round(np)); } catch (e) {} }
      }
      if ((dir > 0 && np >= dur) || (dir < 0 && np <= 0)) { endWindEdge(); return; }
      return;
    }
    if (real) {
      // 실제 음원(Audio): 위치는 Audio.currentTime에서 매 프레임 읽는다
      if (cur.url && dk.status === 'playing') {
        const ct = audioEngine.currentTime() * 1000;
        if (isFinite(ct)) dk.position = ct;
        const durS = audioEngine.duration();
        if (durS > 0 && (!dk.duration || Math.abs(dk.duration - durS * 1000) > 400)) dk.duration = durS * 1000;
        if (dk.duration > 0 && dk.position >= dk.duration - 15 && audioEngine.ended()) { dk.position = dk.duration; onEnded(); }
      }
      // 안드로이드 네이티브 재생: PlaybackService의 주기 state + startNativePolling()이 dk.position을 갱신
      return;
    }
    if (dk.status === 'playing') {
      const dur = dk.duration || 0;
      dk.position += dt * 1000 * DEMO_RATE;
      if (dur > 0 && dk.position >= dur) { dk.position = dur; onEnded(); }
    }
  }

  // ──────────────────────────── 삽입 · 꺼내기 · 교체 시퀀스 (문 열림 → 꺼내기 → 넣기 → 안착 → 문 닫힘) ────────────────────────────
  function flyCard(item, progress, rect) {
    const card = document.createElement('div');
    card.className = 'fly-card';
    card.innerHTML = cassetteSVG(item, { progress });
    card.style.left = rect.left + 'px'; card.style.top = rect.top + 'px';
    card.style.width = rect.width + 'px'; card.style.height = rect.height + 'px';
    return card;
  }
  // 선반의 해당 케이스 중앙에서 출발/도착하는 가로형 테이프 카드의 스테이지 좌표
  function shelfLandingRect(idx) {
    let el = null;
    for (const slot of SHELF.pool) {
      if (slot.idx === idx && slot.el && slot.el.style.display !== 'none') { el = slot.el; break; }
    }
    const sr = stRect(shelfStageEl);
    let c = el ? stRect(el) : null;
    if (!c) c = { left: sr.left + sr.width / 2 - 69, top: sr.top + sr.height / 2 - 89, width: 138, height: 179 };
    const w = 138, h = Math.round(w * 574 / 1000);
    return { left: c.left + c.width / 2 - w / 2, top: c.top + c.height / 2 - h / 2 - 6, width: w, height: h };
  }
  function relTransform(fromRect, toRect) {
    const cx1 = fromRect.left + fromRect.width / 2, cy1 = fromRect.top + fromRect.height / 2;
    const cx2 = toRect.left + toRect.width / 2, cy2 = toRect.top + toRect.height / 2;
    return { dx: cx1 - cx2, dy: cy1 - cy2, s: fromRect.width / toRect.width };
  }
  function flyInAnim(card, toRect, fromRect) {
    const { dx, dy, s } = relTransform(fromRect, toRect);
    return card.animate([
      { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${s.toFixed(4)}) rotate(-3.5deg)`, opacity: 0, offset: 0, easing: 'cubic-bezier(.2,.72,.32,1)' },
      { opacity: 1, offset: 0.1 },
      { transform: `translate(${(dx * 0.48).toFixed(1)}px, ${(dy * 0.48 - 20).toFixed(1)}px) scale(${(((s + 1) / 2) * 1.05).toFixed(4)}) rotate(-1.4deg)`, offset: 0.5, easing: 'cubic-bezier(.32,.02,.3,1)' },
      { transform: 'translate(0px, -5px) scale(1.012) rotate(.3deg)', opacity: 1, offset: 0.84, easing: 'cubic-bezier(.3,0,.4,1)' },
      { transform: 'translate(0px, 0px) scale(1) rotate(0deg)', opacity: 1, offset: 1 }
    ], { duration: 600, fill: 'forwards' });
  }
  function flyOutAnim(card, fromRect, toRect) {
    const { dx, dy, s } = relTransform(toRect, fromRect);
    return card.animate([
      { transform: 'translate(0px, 0px) scale(1) rotate(0deg)', opacity: 1, offset: 0, easing: 'cubic-bezier(.3,0,.25,1)' },
      { transform: 'translate(0px, -9px) scale(1.024) rotate(.4deg)', opacity: 1, offset: 0.14, easing: 'cubic-bezier(.3,.05,.3,1)' },
      { transform: `translate(${(dx * 0.55).toFixed(1)}px, ${(dy * 0.55 - 12).toFixed(1)}px) scale(${(1 + (s - 1) * 0.55).toFixed(4)}) rotate(1.6deg)`, opacity: 1, offset: 0.58, easing: 'cubic-bezier(.3,0,.4,1)' },
      { transform: `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${s.toFixed(4)}) rotate(3deg)`, opacity: 0, offset: 1 }
    ], { duration: 560, fill: 'forwards' });
  }
  function baySettleAnim() {
    try {
      bayTape.animate([
        { transform: 'translateY(-4px) scale(1.028)', offset: 0 },
        { transform: 'translateY(1.5px) scale(0.988)', offset: 0.55 },
        { transform: 'translateY(0px) scale(1)', offset: 1 }
      ], { duration: 280, easing: 'cubic-bezier(.32,.02,.3,1)' });
    } catch (e) {}
  }

  function performSwap(idx, opts) {
    opts = opts || {};
    const item = state.tracks[idx];
    if (!item) return Promise.resolve(false);
    if (state.phase !== 'idle') { pendingSwap = { idx, opts }; return Promise.resolve(false); }
    const tok = ++seqToken;
    const dk = state.deck;
    const wasLoaded = dk.loaded;
    const fromIdx = dk.idx;
    const oldItem = wasLoaded ? state.tracks[fromIdx] : null;
    const oldStatus = dk.status;
    state.phase = wasLoaded ? 'switching' : 'inserting';
    if (windCtx) { windCtx = null; sfx.windStop(true); }
    if (endAdvanceTimer) { clearTimeout(endAdvanceTimer); endAdvanceTimer = null; }
    const shouldPlay = opts.fromNative ? true : (!!opts.autoplay || oldStatus === 'playing');
    if (!opts.fromNative) { stopDeckSource(); sfx.setMotor(false); }
    const subIdx = clamp(opts.subIdx || 0, 0, Math.max(0, listOfItem(item).length - 1));
    const playable = playableOf(item, subIdx);
    dk.loaded = true; dk.idx = idx; dk.subIdx = subIdx;
    dk.position = 0; dk.angleL = 0; dk.angleR = 0;
    dk.duration = (playable && playable.durationMs) || item.durationMs || 0;
    dk.seed = item.seed || 2;
    dk.nativeStarted = opts.fromNative ? (opts.nativeTrackId || (playable && playable.id) || null) : null;
    SHELF.lift = 0; SHELF.liftActive = false; SHELF.lastPos = -999;
    if (!opts.fromNative && playable && playable.url) audioEngine.prepare(playable);
    if (playable && playable.native) ensureNativeLyrics(playable);
    if (shouldPlay) {
      startPlayable(playable, item, { reset: true });
    } else {
      dk.status = oldStatus === 'paused' ? 'paused' : 'stopped';
      updateButtons(); syncHiss();
    }
    updateVfdTime(true);

    return (async () => {
      sfx.unlock(); vib(10);
      sfx.doorOpen(); openDoor();
      await wait(110);
      if (tok !== seqToken) return false;
      // 1) 덱에 있던 테이프 꺼내기 (열린 문으로 선반 위 자기 케이스 쪽으로)
      if (wasLoaded && oldItem && bayTape.firstChild) {
        const fromRect = stRect(bayTape);
        flyEl.innerHTML = '';
        const oldCard = flyCard(oldItem, 0, fromRect);
        flyEl.appendChild(oldCard);
        bayTape.classList.remove('is-in');
        sfx.paperSlide();
        const land = shelfLandingRect(fromIdx);
        flyOutAnim(oldCard, fromRect, land);
        await wait(560);
        if (tok !== seqToken) return false;
        flyEl.innerHTML = '';
      }
      if (tok !== seqToken) return false;
      // 2) 새 테이프 넣기 (선반에서 덱 안으로 상승 궤도)
      setDeckContent(idx, 0);
      bayTape.classList.remove('is-in');
      updateShelf(true);
      const toRect = stRect(bayTape);
      const fromRect2 = shelfLandingRect(idx);
      flyEl.innerHTML = '';
      const card = flyCard(item, 0, toRect);
      flyEl.appendChild(card);
      sfx.paperSlide();
      flyInAnim(card, toRect, fromRect2);
      await wait(620);
      if (tok !== seqToken) return false;
      flyEl.innerHTML = '';
      // 3) 안착 · 문 닫힘
      bayTape.classList.add('is-in');
      baySettleAnim();
      sfx.clunk(); vib(16);
      showTrackVfd(idx, { animate: true });
      updateVfdTime(true);
      await wait(90);
      if (tok !== seqToken) return false;
      closeDoor();
      setTimeout(() => { if (tok === seqToken) { sfx.doorClose(); vib(8); } }, 260);
      await wait(420);
      if (tok !== seqToken) return false;
      state.phase = 'idle';
      updateButtons();
      syncHiss();
      const ps = pendingSwap; pendingSwap = null;
      if (ps) performSwap(ps.idx, ps.opts);
      else maybeSyncDeck();
      return true;
    })();
  }

  function insertSequence(idx, opts) {
    if (state.phase !== 'idle' || state.deck.loaded) return Promise.resolve(false);
    return performSwap(idx, opts || {});
  }

  async function ejectSequence() {
    if (state.phase !== 'idle' || !state.deck.loaded || !state.power) return;
    state.phase = 'ejecting';
    const tok = ++seqToken;
    const dk = state.deck;
    if (windCtx) { windCtx = null; sfx.windStop(true); }
    if (endAdvanceTimer) { clearTimeout(endAdvanceTimer); endAdvanceTimer = null; }
    const item = state.tracks[dk.idx];
    const playable = currentTrack();
    if (playable && playable.url) { audioEngine.setRate(1); audioEngine.stop(); }
    if (playable && playable.native && nativePlayer && dk.nativeStarted) { try { nativePlayer.stop(); } catch (e) {} }
    dk.nativeStarted = null;
    dk.status = 'stopped'; dk.position = 0; dk.angleL = 0; dk.angleR = 0;
    sfx.setMotor(false); syncHiss(); updateButtons();
    updateVfdTime(true);
    sfx.unlock(); sfx.eject(); vib(10);
    openDoor();
    await wait(170);
    if (tok !== seqToken) return;
    const fromRect = stRect(bayTape);
    flyEl.innerHTML = '';
    if (item) {
      const card = flyCard(item, 0, fromRect);
      flyEl.appendChild(card);
      bayTape.classList.remove('is-in');
      updateShelf(true);
      sfx.paperSlide();
      const land = shelfLandingRect(dk.idx);
      flyOutAnim(card, fromRect, land);
      setTimeout(() => {
        if (tok !== seqToken) return;
        closeDoor();
        setTimeout(() => { if (tok === seqToken) sfx.doorClose(); }, 280);
      }, 440);
      await wait(610);
      if (tok !== seqToken) return;
      flyEl.innerHTML = '';
    } else {
      closeDoor();
      await wait(420);
    }
    sfx.clunk(); vib(12);
    await wait(140);
    bayTape.innerHTML = ''; bayTape.classList.remove('is-in');
    audioEngine.clear();
    dk.els = null; dk.loaded = false; dk.status = 'stopped'; dk.position = 0; dk.subIdx = 0;
    state.phase = 'idle';
    updateButtons();
    if (state.power) showEmptyVfd({ animate: true });
    updateVfdTime(true);
  }

  // ──────────────────────────── 재생 중 선반에서 다른 곡 고르기 · 곡 이동 ────────────────────────────
  function maybeSyncDeck() {
    if (!state.deck.loaded || state.phase !== 'idle' || SHELF.dragging) return;
    const ci = clamp(Math.round(SHELF.pos), 0, state.tracks.length - 1);
    if (Math.abs(SHELF.pos - ci) > 0.02) return;
    if (state.deck.idx === ci) return;
    switchDeckTrack(ci);
  }
  function switchDeckTrack(idx, opts) {
    opts = opts || {};
    if (!state.deck.loaded) return;
    const t = state.tracks[idx]; if (!t) return;
    if (state.phase !== 'idle') { pendingSwap = { idx, opts }; return; }
    if (idx === state.deck.idx && !opts.keepItem) return;
    return performSwap(idx, opts);
  }
  // 상단 이전/다음 곡 버튼: 믹스테이프면 수록곡 사이를, 일반 테이프면 선반 이웃 테이프로
  function skipTrack(dir) {
    if (state.phase !== 'idle' || !state.power) return;
    const dk = state.deck;
    const item = currentItem();
    if (!dk.loaded || !item) {
      const maxI = Math.max(0, state.tracks.length - 1);
      SHELF.target = clamp(Math.round(SHELF.pos) + dir, 0, maxI);
      return;
    }
    if (item.kind === 'playlist') {
      const list = listOfItem(item); if (!list.length) return;
      const cur = clamp(dk.subIdx || 0, 0, list.length - 1), n = list.length;
      const next = n <= 1 ? 0 : (state.settings.shuffle ? randOther(n, cur) : (cur + dir + n) % n);
      sfx.unlock(); sfx.click(0.34); vib(5);
      performSwap(dk.idx, { subIdx: next, autoplay: dk.status === 'playing', keepItem: true });
      return;
    }
    const n = state.tracks.length; if (n <= 0) return;
    const next = n === 1 ? 0 : (state.settings.shuffle ? randOther(n, dk.idx) : (dk.idx + dir + n) % n);
    sfx.unlock(); sfx.click(0.34); vib(5);
    SHELF.target = next;
    performSwap(next, { autoplay: dk.status === 'playing' });
  }
  // 믹스테이프 속지/목록에서 번호 탭 → 그 곡으로 바로 건너뛰어 재생
  function jumpToPlaylistTrack(itemIdx, subIdx) {
    if (state.phase !== 'idle' || !state.power) return;
    const item = state.tracks[itemIdx];
    if (!item || item.kind !== 'playlist') return;
    const list = listOfItem(item); if (!list.length) return;
    const si = clamp(subIdx, 0, list.length - 1);
    const dk = state.deck;
    sfx.unlock(); sfx.click(0.34); vib(5);
    if (dk.loaded && dk.idx === itemIdx) {
      if ((dk.subIdx || 0) === si && dk.status === 'playing') return;
      performSwap(itemIdx, { subIdx: si, autoplay: true, keepItem: true });
    } else {
      SHELF.target = itemIdx;
      performSwap(itemIdx, { subIdx: si, autoplay: true });
    }
  }

  // ──────────────────────────── 덱 창 위로 스와이프 → 꺼내기 ────────────────────────────
  let bayDrag = null;
  function cancelBayLong() { if (bayDrag && bayDrag.lp) { clearTimeout(bayDrag.lp); bayDrag.lp = null; } }
  function onBayDown(e) {
    if (state.phase !== 'idle' || !state.deck.loaded) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    bayDrag = { pid: e.pointerId, x0: e.clientX, y0: e.clientY, active: false, dy: 0, ly: e.clientY, lt: performance.now(), vel: 0, longFired: false, lp: null };
    // 덱에 꽂힌 테이프를 길게 누르면 케이스 속지·편집 열기
    bayDrag.lp = setTimeout(() => {
      if (!bayDrag || bayDrag.active || bayDrag.longFired) return;
      if (state.phase !== 'idle' || !state.deck.loaded) return;
      bayDrag.longFired = true; bayDrag.lp = null;
      vib(14); sfx.unlock(); sfx.click(0.5);
      openCase(clamp(state.deck.idx, 0, state.tracks.length - 1));
    }, 600);
  }
  function onBayMove(e) {
    if (!bayDrag || e.pointerId !== bayDrag.pid) return false;
    const d = bayDrag;
    if (d.longFired) return false;
    const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    if (!d.active && (Math.abs(dx) > 7 || Math.abs(dy) > 7)) cancelBayLong();
    if (!d.active) {
      if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx) * 1.15) {
        d.active = true;
        try { bayEl.setPointerCapture(e.pointerId); } catch (err) {}
        sfx.unlock(); vib(5);
      } else if (Math.abs(dx) > 16) { bayDrag = null; return false; }
      else return false;
    }
    if (e.cancelable) e.preventDefault();
    d.dy = clamp(dy, -60, 60);
    const now = performance.now();
    const dt = Math.max(1, now - d.lt);
    d.vel = d.vel * 0.5 + ((e.clientY - d.ly) * 1000 / dt) * 0.5;
    d.ly = e.clientY; d.lt = now;
    return true;
  }
  function onBayUp(e) {
    if (!bayDrag || e.pointerId !== bayDrag.pid) return;
    cancelBayLong();
    const d = bayDrag; bayDrag = null;
    if (d.longFired || !d.active || !state.power) return;
    if (Math.abs(d.dy) > 34 || (Math.abs(d.vel) > 400 && Math.abs(d.dy) > 12)) doEjectWithHold();
  }

  // ──────────────────────────── 설정 시트 · 라벨 · 케이스 · 믹스테이프 · 가사 ────────────────────────────
  function updateSettingsUI() {
    const setSw = (id, on) => { const b = $(id); if (b) b.setAttribute('aria-checked', on ? 'true' : 'false'); };
    setSw('#set-shuffle', state.settings.shuffle);
    setSw('#set-repeat', state.settings.repeatOne);
    setSw('#set-hiss', state.settings.hiss);
    updateSleepUI();
  }
  function renderEditor(skipInput) {
    const ci = clamp(Math.round(SHELF.pos), 0, state.tracks.length - 1);
    const t = state.tracks[ci]; if (!t) return;
    const lab = labelOf(t);
    const prev = $('#set-preview');
    if (prev) prev.innerHTML = cassetteSVG(t, { progress: t.shelfProgress == null ? 0.2 : t.shelfProgress });
    if (!skipInput && labelInputEl) labelInputEl.value = lab.title;
    if (!skipInput && labelMemoEl) labelMemoEl.value = lab.memo || '';
    if (!skipInput && labelDateEl) labelDateEl.value = lab.date || '';
    const col = lab.color || '';
    $$('.swatch').forEach(b => b.classList.toggle('is-sel', b.dataset.color === col));
  }
  function openSettings(focusInput) {
    if (!modalEl.hidden) closeCase();
    if (!plEditorEl.hidden) closePlaylistEditor();
    state.settingsOpen = true;
    renderEditor(false);
    updateSettingsUI();
    settingsEl.hidden = false;
    if (focusInput) setTimeout(() => { try { labelInputEl.focus(); } catch (e) {} }, 280);
    sfx.unlock(); sfx.click(0.4);
  }
  function closeSettings() {
    if (!state.settingsOpen) return;
    state.settingsOpen = false;
    settingsEl.hidden = true;
    try { labelInputEl.blur(); } catch (e) {}
    sfx.unlock(); sfx.click(0.35);
  }
  function refreshTrackLabel(id) {
    // 선반에 보이는 모든 케이스(믹스테이프가 포함한 곡 변경 포함) 다시 바인딩
    SHELF.pool.forEach(s => { s.idx = null; });
    SHELF.lastPos = -999;
    updateShelf(true);
    const idx = state.tracks.findIndex(x => x.id === id);
    if (SHELF.reflIdx === clamp(Math.round(SHELF.pos), 0, state.tracks.length - 1) && reflArtEl) {
      const rt = state.tracks[SHELF.reflIdx]; if (rt) reflArtEl.innerHTML = coverSVG(rt, { progress: rt.shelfProgress == null ? 0.2 : rt.shelfProgress });
    }
    const dk = state.deck;
    if (dk.loaded) {
      const item = currentItem();
      if (item && (item.id === id || (item.kind === 'playlist' && (item.trackIds || []).indexOf(id) >= 0))) {
        if (item.id === id || (item.kind === 'playlist' && (item.trackIds || []).indexOf(id) >= 0)) {
          const p = dk.duration ? clamp(dk.position / dk.duration, 0, 1) : 0;
          setDeckContent(dk.idx, p);
          bayTape.classList.add('is-in');
        }
        showTrackVfd(dk.idx, { animate: true, instantSwap: true });
      }
    }
    if (state.modalId === id && state.caseIdx >= 0) renderCaseModal();
    updateShelfUI();
    if (state.settingsOpen) renderEditor(true);
  }

  // ── 가사 (LRC / 내장 가사) ──
  function parseLrc(text) {
    if (!text) return { raw: '', lines: [], synced: false, meta: {} };
    const raw = String(text).replace(/\r\n?/g, '\n').replace(/^\uFEFF/, '').trim();
    const out = []; const meta = {}; let synced = false;
    raw.split('\n').forEach(line => {
      const tags = [];
      const re = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
      let m, last = 0;
      while ((m = re.exec(line)) !== null) {
        const frac = m[3] ? Number('0.' + m[3]) : 0;
        tags.push(Math.round((Number(m[1]) * 60 + Number(m[2]) + frac) * 1000));
        last = m.index + m[0].length;
      }
      if (tags.length) {
        synced = true;
        const txt = line.slice(last).trim();
        tags.forEach(t => out.push({ t, text: txt }));
      } else {
        const tm = line.match(/^\[([a-zA-Z]+):(.*)\]$/);
        if (tm) meta[tm[1].toLowerCase()] = tm[2].trim();
        else if (line.trim()) out.push({ t: -1, text: line.trim() });
      }
    });
    if (synced) out.sort((a, b) => a.t - b.t);
    return { raw, lines: out, synced, meta };
  }
  function getLyricsInfo(track) {
    if (!track) return { raw: '', lines: [], synced: false, meta: {} };
    const stored = state.lyrics[track.id];
    let text = '';
    if (stored) text = typeof stored === 'string' ? stored : (stored.lrc || stored.text || '');
    if (!text) text = track.lyrics || '';
    return parseLrc(text);
  }
  function currentLyricLine(info, posMs) {
    if (!info || !info.lines || !info.lines.length || !info.synced) return -1;
    let lo = 0, hi = info.lines.length - 1, ans = -1;
    while (lo <= hi) { const mid = (lo + hi) >> 1; if (info.lines[mid].t <= posMs) { ans = mid; lo = mid + 1; } else hi = mid - 1; }
    return ans;
  }
  function saveLyricsFor(id, text, source) {
    const clean = String(text || '').replace(/\r\n?/g, '\n').trim();
    if (!clean) { delete state.lyrics[id]; } else { state.lyrics[id] = { text: clean, source: source || 'file', at: Date.now() }; }
    saveLyricsStore();
  }
  function renderCaseLyrics(t) {
    if (!caseLyricsEl) return;
    const info = getLyricsInfo(t);
    const clearBtn = $('#case-lrc-clear');
    if (clearBtn) clearBtn.hidden = !(info.raw && info.raw.length);
    if (!info.raw || !info.lines.length) {
      caseLyricsEl.innerHTML = '<span class="ly-empty">아직 가사가 없어요. 내장 가사가 있으면 자동으로 보여 주고, .lrc 파일을 불러와 이 곡에 연결할 수도 있어요.</span>';
      return;
    }
    if (!info.synced) {
      caseLyricsEl.innerHTML = `<div class="ly-plain">${info.lines.map(l => esc(l.text)).join('<br>')}</div>`;
      return;
    }
    caseLyricsEl.innerHTML = info.lines.map((l, i) => `<span class="ly-line" data-i="${i}">${esc(l.text || ' ')}</span>`).join('');
    updateCaseLyricsNow(true);
  }
  function updateCaseLyricsNow(force) {
    if (modalEl.hidden || state.caseIdx < 0) return;
    const t = state.tracks[state.caseIdx]; if (!t) return;
    if (t.kind === 'playlist') {
      const dk = state.deck;
      $$('.pl-track-row', $('#case-playlist-box')).forEach((row, i) => row.classList.toggle('is-cur', dk.loaded && dk.idx === state.caseIdx && (dk.subIdx || 0) === i));
      return;
    }
    const info = getLyricsInfo(t);
    if (!info.synced || !info.lines.length) return;
    const dk = state.deck;
    const curTr = currentTrack();
    if (!(dk.loaded && curTr && curTr.id === t.id)) return;
    if (dk.status === 'stopped' && !force) return;
    const cur = currentLyricLine(info, dk.position || 0);
    const nowEl = caseLyricsEl.querySelector('.ly-line.is-now');
    const nextEl = cur >= 0 ? caseLyricsEl.querySelector('.ly-line[data-i="' + cur + '"]') : null;
    if (nowEl && nowEl !== nextEl) nowEl.classList.remove('is-now');
    if (nextEl && !nextEl.classList.contains('is-now')) {
      nextEl.classList.add('is-now');
      try { nextEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {}
    }
  }
  let chipTick = 0;
  function updateLyricChip(now) {
    if (!lyricChipEl) return;
    if (now - chipTick < 140) return; chipTick = now;
    const dk = state.deck;
    if (!state.power || !dk.loaded || dk.status === 'stopped') { if (!lyricChipEl.hidden) lyricChipEl.hidden = true; return; }
    const cur = currentTrack();
    if (!cur) { lyricChipEl.hidden = true; return; }
    const info = getLyricsInfo(cur);
    if (!info.raw || !info.lines || !info.lines.length) { if (!lyricChipEl.hidden) lyricChipEl.hidden = true; return; }
    let txt = '';
    if (info.synced) {
      const i = currentLyricLine(info, dk.position || 0);
      if (i >= 0 && info.lines[i] && info.lines[i].text) txt = info.lines[i].text;
      else { const nx = info.lines.find(l => l.t > (dk.position || 0) && l.text); txt = nx ? nx.text : (info.lines[0].text || ''); }
    } else {
      txt = info.lines.find(l => l.text) ? info.lines.find(l => l.text).text : '';
    }
    if (!txt) { if (!lyricChipEl.hidden) lyricChipEl.hidden = true; return; }
    lyricChipEl.hidden = false;
    if (lyricChipTxtEl.textContent !== txt) lyricChipTxtEl.textContent = txt;
  }

  // ── 케이스 모달 (종이 속지 · 메모 · 스타일 · 가사) ──
  let modalCloseTimer = null;
  function buildStyleChips(container, kind, activeKey, onPick) {
    if (!container) return;
    const defs = kind === 'case' ? CASE_STYLES : LABEL_STYLES;
    container.innerHTML = Object.keys(defs).map(k => {
      const d = defs[k];
      return `<button class="style-chip${k === activeKey ? ' is-sel' : ''}" type="button" data-key="${k}"><i style="background:${d.sw}"></i><span>${esc(d.name)}</span></button>`;
    }).join('');
    Array.from(container.children).forEach(b => b.addEventListener('click', () => { onPick(b.dataset.key); }));
  }
  function renderCaseModal() {
    const idx = state.caseIdx;
    const t = state.tracks[idx]; if (!t) return;
    const lab = labelOf(t);
    const p = t.shelfProgress == null ? 0.2 : t.shelfProgress;
    $('#modal-track-title').textContent = (t.kind === 'playlist' ? '믹스테이프 · ' : '케이스 · ') + lab.title;
    $('#jewel-lid-front').innerHTML = coverSVG(t, { progress: p });
    $('#jewel-tray').innerHTML = indexCardHTML(t);
    $('#case-title').textContent = lab.title;
    const sub = $('#case-sub'), dur = $('#case-dur');
    if (t.kind === 'playlist') { sub.textContent = '믹스테이프 · ' + listOfItem(t).length + '곡'; dur.textContent = ''; }
    else { sub.textContent = t.artist || ''; dur.textContent = fmtTime(t.durationMs || 0); }
    if (caseMemoEl) caseMemoEl.value = lab.memo || '';
    if (caseDateEl) caseDateEl.value = lab.date || '';
    buildStyleChips($('#case-colors'), 'case', lab.caseStyle, key => { setLabelField(t.id, 'caseStyle', key); refreshTrackLabel(t.id); renderCaseModal(); });
    buildStyleChips($('#case-styles'), 'label', lab.labelStyle, key => { setLabelField(t.id, 'labelStyle', key); refreshTrackLabel(t.id); renderCaseModal(); });
    const plBox = $('#case-playlist-box');
    const lyrHead = $('#case-lyrics-head'), lyr = $('#case-lyrics');
    if (t.kind === 'playlist') {
      plBox.hidden = false; lyrHead.hidden = true; lyr.hidden = true;
      const list = listOfItem(t);
      const dk = state.deck;
      plBox.innerHTML = `<div class="case-pl-head"><span class="case-cap">수록곡 · 번호를 누르면 그 곡으로 바로 재생해요</span></div>
        <div class="pl-track-list">${list.length ? list.map((tr, i) => `<button class="pl-track-row${(dk.loaded && dk.idx === idx && (dk.subIdx || 0) === i) ? ' is-cur' : ''}" type="button" data-sub="${i}"><span class="pl-num">${i + 1}</span><span class="pl-tt">${esc(labelOf(tr).title || '제목 없음')} <span class="pl-art">${esc(tr.artist || '')}</span></span><span class="pl-dur">${fmtTime(tr.durationMs || 0)}</span></button>`).join('') : '<div class="pl-empty">수록곡이 없어요.</div>'}</div>
        <div class="case-pl-actions"><button class="mini-btn" id="case-pl-edit2" type="button">수록곡 추가·편집</button>
          <button class="mini-btn" id="case-pl-share2" type="button">테이프 파일 공유</button>
          <button class="mini-btn" id="case-pl-save2" type="button">파일로 저장</button>
          <button class="mini-btn" id="case-pl-now" type="button">1번 곡부터 재생</button></div>`;
      $$('.pl-track-row', plBox).forEach(btn => btn.addEventListener('click', () => { jumpToPlaylistTrack(idx, Number(btn.dataset.sub)); renderCaseModal(); }));
      const openEdit = () => openPlaylistEditor(t.id);
      const doShare = () => exportPlaylistTape(idx);
      const doSaveFile = () => savePlaylistTape(idx);
      const editBtn = $('#case-pl-edit2', plBox); if (editBtn) editBtn.addEventListener('click', openEdit);
      const shareBtn = $('#case-pl-share2', plBox); if (shareBtn) shareBtn.addEventListener('click', doShare);
      const saveFileBtn = $('#case-pl-save2', plBox); if (saveFileBtn) saveFileBtn.addEventListener('click', doSaveFile);
      const nowBtn = $('#case-pl-now', plBox); if (nowBtn) nowBtn.addEventListener('click', () => jumpToPlaylistTrack(idx, 0));
    } else {
      plBox.hidden = true; plBox.innerHTML = '';
      lyrHead.hidden = false; lyr.hidden = false;
      renderCaseLyrics(t);
    }
  }
  function openCase(idx) {
    const t = state.tracks[idx]; if (!t) return;
    if (state.settingsOpen) closeSettings();
    if (!plEditorEl.hidden) closePlaylistEditor();
    if (modalCloseTimer) { clearTimeout(modalCloseTimer); modalCloseTimer = null; }
    state.modalId = t.id; state.caseIdx = idx;
    modalEl.hidden = false;
    renderCaseModal();
    ensureNativeArt(t); ensureNativeLyrics(t);
    jewelEl.classList.remove('is-open');
    requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => {
      if (state.modalId === t.id) jewelEl.classList.add('is-open');
    })));
    sfx.unlock(); sfx.caseOpen();
  }
  function closeCase() {
    if (modalEl.hidden) return;
    jewelEl.classList.remove('is-open');
    sfx.caseClose();
    state.modalId = null; state.caseIdx = -1;
    if (modalCloseTimer) clearTimeout(modalCloseTimer);
    modalCloseTimer = setTimeout(() => { modalEl.hidden = true; modalCloseTimer = null; }, 340);
  }

  // ── 믹스테이프 (플레이리스트 테이프) 편집 ──
  function openPlaylistEditor(id) {
    const pl = id ? state.playlists.find(p => p.id === id) : null;
    state.plEditId = pl ? pl.id : null;
    state.plSel = pl ? (pl.trackIds || []).filter(tid => baseById(tid)).slice() : [];
    state.plColor = (pl && pl.color && PALETTE[pl.color]) ? pl.color : 'lavender';
    state.plStyle = (pl && LABEL_STYLES[pl.labelStyle]) ? pl.labelStyle : 'classic';
    state.plCover = (pl && pl.coverUrl) ? String(pl.coverUrl) : null;
    $('#pl-title').textContent = pl ? '믹스테이프 편집' : '믹스테이프 만들기';
    $('#pl-name').value = pl ? pl.title : '';
    $('#pl-date').value = pl ? (pl.date || '') : '';
    $('#pl-memo').value = pl ? (pl.memo || '') : '';
    $('#pl-save').textContent = pl ? '테이프 저장' : '테이프 만들기';
    $('#pl-delete').hidden = !pl;
    const plSaveFileBtn = $('#pl-savefile'); if (plSaveFileBtn) plSaveFileBtn.hidden = !pl;
    if (!modalEl.hidden) closeCase();
    if (state.settingsOpen) closeSettings();
    plEditorEl.hidden = false;
    renderPlaylistEditor();
    sfx.unlock(); sfx.click(0.45);
  }
  function closePlaylistEditor() {
    if (plEditorEl.hidden) return;
    plEditorEl.hidden = true; state.plEditId = null; state.plCover = null;
    sfx.unlock(); sfx.click(0.35);
  }

  // 선택한 사진을 최대 720px·JPEG 0.84 data URL로 줄여 플레이리스트 coverUrl에 쓸 수 있게 한다
  function fileToPlaylistCover(file) {
    return new Promise((resolve, reject) => {
      if (!file || !(/^image\//i.test(file.type || '') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(file.name || ''))) {
        reject(new Error('not_image')); return;
      }
      let url = '';
      try { url = URL.createObjectURL(file); } catch (e) { reject(e); return; }
      const img = new Image();
      const cleanup = () => { try { URL.revokeObjectURL(url); } catch (e) {} };
      img.onload = () => {
        try {
          const maxPx = 720;
          const nw = img.naturalWidth || img.width, nh = img.naturalHeight || img.height;
          if (!nw || !nh) throw new Error('empty_image');
          const scale = Math.min(1, maxPx / Math.max(nw, nh));
          const w = Math.max(1, Math.round(nw * scale)), h = Math.max(1, Math.round(nh * scale));
          const cv = document.createElement('canvas');
          cv.width = w; cv.height = h;
          const cx = cv.getContext('2d');
          if (!cx) throw new Error('no_canvas');
          cx.fillStyle = '#16181d'; cx.fillRect(0, 0, w, h);
          try { cx.imageSmoothingEnabled = true; cx.imageSmoothingQuality = 'high'; } catch (e) {}
          cx.drawImage(img, 0, 0, w, h);
          resolve(cv.toDataURL('image/jpeg', 0.84));
        } catch (e) { reject(e); }
        finally { cleanup(); }
      };
      img.onerror = () => { cleanup(); reject(new Error('image_load')); };
      img.src = url;
    });
  }
  function renderPlaylistEditor() {
    const coverPrev = $('#pl-cover-preview'), coverImg = $('#pl-cover-preview-img'), coverClear = $('#pl-cover-clear');
    const hasCover = !!state.plCover;
    if (coverPrev && coverImg) {
      coverPrev.hidden = !hasCover;
      if (hasCover) {
        if (coverImg.getAttribute('src') !== state.plCover) coverImg.src = state.plCover;
      } else {
        coverImg.removeAttribute('src');
      }
    }
    if (coverClear) coverClear.hidden = !hasCover;
    const cw = $('#pl-colors');
    if (cw) {
      cw.innerHTML = PALETTE_KEYS.map(k => `<button class="style-chip${state.plColor === k ? ' is-sel' : ''}" type="button" data-key="${k}"><i style="background:linear-gradient(135deg, ${PALETTE[k].spine}, ${PALETTE[k].band})"></i><span>${esc(PALETTE[k].name)}</span></button>`).join('');
      Array.from(cw.children).forEach(b => b.addEventListener('click', () => { state.plColor = b.dataset.key; renderPlaylistEditor(); }));
    }
    buildStyleChips($('#pl-styles'), 'label', state.plStyle, key => { state.plStyle = key; renderPlaylistEditor(); });
    const base = state.baseTracks;
    const selWrap = $('#pl-selected');
    selWrap.innerHTML = state.plSel.length ? state.plSel.map((tid, i) => {
      const t = baseById(tid); if (!t) return '';
      return `<div class="pl-pool-row is-sel" data-tid="${esc(tid)}">
        <span class="pp-num">${i + 1}.</span>
        <span class="pp-tt">${esc(labelOf(t).title)} <small style="color:#8a9199;font-weight:600">· ${esc(t.artist || '')}</small></span>
        <span class="pl-tools"><button class="pl-tool" type="button" data-act="up" data-i="${i}" aria-label="위로">↑</button><button class="pl-tool" type="button" data-act="down" data-i="${i}" aria-label="아래로">↓</button><button class="pl-tool" type="button" data-act="rm" data-i="${i}" aria-label="빼기">✕</button></span></div>`;
    }).join('') : '<div class="pl-empty">아래 선반 목록에서 곡을 골라 1·2·3… 순서대로 담아 보세요.</div>';
    Array.from(selWrap.querySelectorAll('.pl-tool')).forEach(btn => btn.addEventListener('click', e => {
      e.stopPropagation();
      const i = Number(btn.dataset.i), act = btn.dataset.act;
      if (act === 'rm') state.plSel.splice(i, 1);
      else if (act === 'up' && i > 0) { const x = state.plSel[i - 1]; state.plSel[i - 1] = state.plSel[i]; state.plSel[i] = x; }
      else if (act === 'down' && i < state.plSel.length - 1) { const x = state.plSel[i + 1]; state.plSel[i + 1] = state.plSel[i]; state.plSel[i] = x; }
      renderPlaylistEditor();
    }));
    $('#pl-count').textContent = state.plSel.length + '곡';
    const pool = $('#pl-pool');
    pool.innerHTML = base.map(t => {
      const pos = state.plSel.indexOf(t.id);
      const sel = pos >= 0;
      return `<button class="pl-pool-row${sel ? ' is-sel' : ''}" type="button" data-tid="${esc(t.id)}">
        <span class="pp-check">${sel ? '✓' : ''}</span>
        <span class="pp-tt">${esc(labelOf(t).title)} <small style="color:#8a9199;font-weight:600">· ${esc(t.artist || '')}</small></span>
        ${sel ? `<span class="pp-num">${pos + 1}</span>` : ''}</button>`;
    }).join('') || '<div class="pl-empty">선반에 곡이 없어요.</div>';
    Array.from(pool.querySelectorAll('.pl-pool-row')).forEach(btn => btn.addEventListener('click', () => {
      const tid = btn.dataset.tid;
      const pos = state.plSel.indexOf(tid);
      if (pos >= 0) state.plSel.splice(pos, 1); else state.plSel.push(tid);
      renderPlaylistEditor();
    }));
  }
  function savePlaylistFromEditor() {
    const title = ($('#pl-name').value || '').trim() || ('믹스테이프 ' + (state.playlists.length + 1));
    const memo = ($('#pl-memo').value || '').trim();
    const date = ($('#pl-date').value || '').trim();
    if (!state.plSel.length) { toast('수록곡을 한 곡 이상 골라 주세요'); return; }
    const pal = PALETTE[state.plColor] || PALETTE.lavender;
    const wasEdit = !!state.plEditId;
    let pl = wasEdit ? state.playlists.find(p => p.id === state.plEditId) : null;
    if (!pl) {
      pl = { id: 'pl-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 900 + 100), seed: 2.2 + Math.random() * 8 };
      state.playlists.push(pl);
    }
    pl.title = title; pl.artist = '믹스테이프'; pl.trackIds = state.plSel.slice();
    pl.color = state.plColor; pl.labelStyle = state.plStyle; pl.memo = memo; pl.date = date;
    pl.spine = pal.spine; pl.spineInk = pal.spineInk;
    if (state.plCover) pl.coverUrl = state.plCover; else delete pl.coverUrl;
    savePlaylists();
    const changedId = pl.id;
    const dk = state.deck; const loadedItem = dk.loaded ? state.tracks[dk.idx] : null;
    const loadedId = loadedItem ? loadedItem.id : null; const loadedSub = dk.subIdx || 0;
    composeTracks();
    if (loadedId) {
      const ni = findShelfIdxById(loadedId);
      if (ni >= 0) { dk.idx = ni; if (loadedItem.kind === 'playlist') dk.subIdx = clamp(loadedSub, 0, Math.max(0, listOfItem(state.tracks[ni]).length - 1)); }
    }
    SHELF.pool.forEach(s => { s.idx = null; }); SHELF.base = -1; SHELF.reflIdx = -1; SHELF.lastPos = -999;
    const newIdx = findShelfIdxById(changedId);
    if (newIdx >= 0) { SHELF.pos = newIdx; SHELF.target = newIdx; SHELF.vel = 0; }
    updateShelf(true);
    if (!modalEl.hidden && state.caseIdx >= 0) {
      const cur = state.tracks[state.caseIdx];
      state.caseIdx = cur ? findShelfIdxById(cur.id) : -1;
      if (state.caseIdx >= 0) state.modalId = state.tracks[state.caseIdx].id;
      renderCaseModal();
    }
    closePlaylistEditor();
    toast(wasEdit ? '믹스테이프를 저장했어요' : '믹스테이프를 선반에 꽂았어요');
    if (newIdx >= 0 && state.phase === 'idle' && state.power) {
      SHELF.pos = newIdx; SHELF.target = newIdx; SHELF.vel = 0; updateShelf(true);
      performSwap(newIdx, { autoplay: false });
    }
  }
  function deletePlaylistById(id) {
    const i = state.playlists.findIndex(p => p.id === id); if (i < 0) return;
    const dk = state.deck;
    const wasLoaded = dk.loaded && state.tracks[dk.idx] && state.tracks[dk.idx].id === id;
    state.playlists.splice(i, 1); savePlaylists();
    try { idbDeleteTape(id); } catch (e) {}
    composeTracks();
    SHELF.pool.forEach(s => { s.idx = null; }); SHELF.base = -1; SHELF.reflIdx = -1; SHELF.lastPos = -999;
    if (wasLoaded) {
      stopDeckSource(); dk.loaded = false; dk.els = null; dk.status = 'stopped'; dk.position = 0; dk.subIdx = 0;
      bayTape.innerHTML = ''; bayTape.classList.remove('is-in'); updateButtons(); showEmptyVfd({ animate: false }); updateVfdTime(true);
    } else if (dk.loaded) {
      const cur = currentItem(); const ni = cur ? findShelfIdxById(cur.id) : -1; if (ni >= 0) dk.idx = ni;
    }
    const sel = clamp(Math.round(SHELF.pos), 0, Math.max(0, state.tracks.length - 1));
    SHELF.pos = sel; SHELF.target = sel; SHELF.vel = 0;
    updateShelf(true);
    if (!modalEl.hidden) closeCase();
    closePlaylistEditor();
    toast('믹스테이프를 삭제했어요');
  }

  // ── .tapediary 공유 · 가져오기 (JSON 번들, 외부 라이브러리 없음) ──
  function abToB64(buf) { let binary = ''; const bytes = new Uint8Array(buf); const chunk = 0x8000; for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk)); return btoa(binary); }
  function b64ToBytes(b64) { const bin = atob(b64); const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }
  function b64ToBlob(b64, mime) { return new Blob([b64ToBytes(b64)], { type: mime || 'application/octet-stream' }); }
  function dataUrlParts(u) { const m = /^data:([^;,]+)?(?:;base64)?,(.*)$/.exec(String(u || '')); if (!m) return null; return { mime: m[1] || 'image/jpeg', data: m[2] }; }
  function blobToB64(blob) { return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => { const s = String(fr.result || ''); const i = s.indexOf(','); res(i >= 0 ? s.slice(i + 1) : s); }; fr.onerror = () => rej(fr.error); fr.readAsDataURL(blob); }); }
  function guessMimeFromName(name) { const ext = String(name || '').toLowerCase().split('.').pop(); return ({ mp3: 'audio/mpeg', m4a: 'audio/mp4', flac: 'audio/flac', wav: 'audio/wav', ogg: 'audio/ogg', aac: 'audio/aac', lrc: 'text/plain' })[ext] || 'application/octet-stream'; }
  async function buildTapeBundleFromPlaylist(item) {
    const lab = labelOf(item);
    const tracks = [];
    for (const t of listOfItem(item)) {
      const entry = { title: labelOf(t).title || t.title || '제목 없음', artist: t.artist || '', album: t.album || '', durationMs: t.durationMs || 0, lyrics: (getLyricsInfo(t).raw || ''), fileName: t.fileName || '', nativeId: (state.native && t.native) ? String(t.id) : null };
      if (t.coverUrl) {
        if (String(t.coverUrl).startsWith('data:')) { const d = dataUrlParts(t.coverUrl); if (d) entry.cover = { mime: d.mime, data: d.data }; }
        else if (String(t.coverUrl).startsWith('blob:')) { try { const r = await fetch(t.coverUrl); const b = await r.blob(); entry.cover = { mime: b.type || 'image/jpeg', data: await blobToB64(b) }; } catch (e) {} }
      }
      if (t.url && String(t.url).startsWith('blob:')) { try { const r = await fetch(t.url); const b = await r.blob(); entry.audio = { mime: b.type || guessMimeFromName(entry.fileName), data: await blobToB64(b) }; } catch (e) {} }
      tracks.push(entry);
    }
    const bundle = { format: 'tapediary.mixtape', version: 1, title: lab.title, memo: lab.memo || '', date: lab.date || '', color: lab.color || '', caseStyle: lab.caseStyle, labelStyle: lab.labelStyle, seed: item.seed || 3.3, spine: item.spine, spineInk: item.spineInk, tracks };
    // 믹스테이프 대표 배경 사진도 번들에 넣어 공유/백업 때 그대로 따라가게 한다
    if (item.coverUrl) {
      const cu = String(item.coverUrl);
      if (cu.startsWith('data:')) {
        const d = dataUrlParts(cu);
        if (d) bundle.cover = { mime: d.mime, data: d.data };
      } else if (cu.startsWith('blob:')) {
        try { const r = await fetch(cu); const b = await r.blob(); bundle.cover = { mime: b.type || 'image/jpeg', data: await blobToB64(b) }; } catch (e) {}
      }
    }
    return bundle;
  }
  async function exportPlaylistTape(itemIdx) {
    const item = state.tracks[itemIdx]; if (!item || item.kind !== 'playlist') return;
    toast('테이프 파일을 만드는 중이에요…');
    let bundle;
    try { bundle = await buildTapeBundleFromPlaylist(item); } catch (e) { toast('테이프 파일을 만들지 못했어요'); return; }
    const fname = (String(bundle.title || 'mixtape').replace(/[\\/:*?"<>|]/g, '_') || 'mixtape') + '.tapediary';
    if (state.native && nativePlayer && typeof nativePlayer.shareTape === 'function') {
      try { nativePlayer.shareTape(JSON.stringify(bundle)); toast('공유할 앱을 골라 주세요'); return; } catch (e) {}
    }
    const json = JSON.stringify(bundle);
    try {
      if (navigator.share && navigator.canShare) {
        const file = new File([json], fname, { type: 'application/json' });
        if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: bundle.title }); return; }
      }
    } catch (e) {}
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = fname; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 4000);
    toast('테이프 파일을 내려받았어요 · ' + fname);
  }
  // 플레이리스트 테이프를 공유 시트 없이 .tapediary 파일로 바로 저장한다.
  // 네이티브: 다운로드 폴더에 MediaStore로 저장(Android 10+) / 파일 저장 창 폴백 → onTapeSaved 콜백
  // 웹: <a download>로 즉시 내려받기
  async function savePlaylistTape(itemIdx) {
    const item = state.tracks[itemIdx]; if (!item || item.kind !== 'playlist') return;
    toast('테이프 파일을 만드는 중이에요…');
    let bundle;
    try { bundle = await buildTapeBundleFromPlaylist(item); } catch (e) { toast('테이프 파일을 만들지 못했어요'); return; }
    const fname = (String(bundle.title || 'mixtape').replace(/[\\/:*?"<>|]/g, '_') || 'mixtape') + '.tapediary';
    const json = JSON.stringify(bundle);
    if (state.native && nativePlayer && typeof nativePlayer.saveTape === 'function') {
      try { nativePlayer.saveTape(json); return; } catch (e) { toast('테이프 파일을 저장하지 못했어요'); return; }
    }
    try {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = fname; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) {} }, 4000);
      toast('테이프 파일을 내려받았어요 · ' + fname);
    } catch (e) { toast('테이프 파일을 저장하지 못했어요'); }
  }
  function parseTapeBundle(obj) {
    if (!obj || typeof obj !== 'object') throw new Error('bad');
    if (obj.format !== 'tapediary.mixtape' || !Array.isArray(obj.tracks)) throw new Error('bad');
    return obj;
  }
  async function importTapeData(bundle, opts) {
    opts = opts || {};
    if (!bundle || !Array.isArray(bundle.tracks)) return;
    if (state.native && nativePlayer && typeof nativePlayer.importTape === 'function') {
      let res = null;
      try { res = JSON.parse(nativePlayer.importTape(JSON.stringify(bundle)) || 'null'); } catch (e) { res = null; }
      if (!res || !res.playlist) { toast('테이프 파일을 가져오지 못했어요'); return; }
      try { applyNativeTracks(JSON.parse(nativePlayer.listTracks())); } catch (e) {}
      addImportedPlaylist(res.playlist, opts);
      return;
    }
    const ids = [];
    for (let i = 0; i < bundle.tracks.length; i++) {
      const tr = bundle.tracks[i] || {};
      let url = null, coverUrl = null;
      if (tr.audio && tr.audio.data) {
        const blob = b64ToBlob(tr.audio.data, tr.audio.mime || guessMimeFromName(tr.fileName || 'x.mp3'));
        url = URL.createObjectURL(blob);
      }
      if (tr.cover && tr.cover.data) {
        const cb = b64ToBlob(tr.cover.data, tr.cover.mime || 'image/jpeg');
        coverUrl = URL.createObjectURL(cb);
      }
      const hash = hashStr((tr.title || '') + '|' + (tr.artist || '') + '|' + i);
      const pal = PALETTE[PALETTE_KEYS[hash % PALETTE_KEYS.length]];
      const artKeys = ['endworld', 'breathe', 'wink', 'summer', 'alley', 'drive', 'snow'];
      const dur = Number(tr.durationMs) || (url ? Math.round(await probeDurationMs(url)) : 180000);
      const id = 'file-imp-' + Date.now().toString(36) + '-' + i + '-' + (hash % 9973);
      const track = { id, title: tr.title || '제목 없음', artist: tr.artist || '알 수 없는 아티스트', album: tr.album || '', durationMs: dur, coverUrl, url, fileName: tr.fileName || (tr.title || 'track'), art: artKeys[hash % artKeys.length], spine: pal.spine, spineInk: pal.spineInk, shelfProgress: 0.16 + ((hash % 60) / 100), seed: 1 + ((hash % 97) / 10) * 1.7, user: true, imported: true, lyrics: tr.lyrics || '' };
      if (tr.lyrics) state.lyrics[id] = { text: tr.lyrics, source: 'tape', at: Date.now() };
      state.userTracks.unshift(track);
      ids.push(id);
    }
    saveLyricsStore();
    const plId = opts.storeId || ('pl-imp-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 900 + 100));
    let plCoverUrl = null;
    if (bundle.cover && bundle.cover.data) plCoverUrl = 'data:' + (bundle.cover.mime || 'image/jpeg') + ';base64,' + bundle.cover.data;
    const pl = { id: plId, title: bundle.title || '공유받은 믹스테이프', artist: '믹스테이프', trackIds: ids, color: (bundle.color && PALETTE[bundle.color]) ? bundle.color : 'lavender', caseStyle: (bundle.caseStyle && CASE_STYLES[bundle.caseStyle]) ? bundle.caseStyle : 'clear', labelStyle: (bundle.labelStyle && LABEL_STYLES[bundle.labelStyle]) ? bundle.labelStyle : 'classic', memo: bundle.memo || '', date: bundle.date || '', seed: bundle.seed || 3.3, spine: bundle.spine || PALETTE.lavender.spine, spineInk: bundle.spineInk || PALETTE.lavender.spineInk, coverUrl: plCoverUrl, imported: true };
    addImportedPlaylist(pl, opts);
    if (!opts.fromStore) { try { idbPutTape(pl.id, bundle); } catch (e) {} }
  }
  function addImportedPlaylist(plData, opts) {
    opts = opts || {};
    const id = plData.id || ('pl-imp-' + Date.now().toString(36));
    const pl = Object.assign({ artist: '믹스테이프', color: 'lavender', caseStyle: 'clear', labelStyle: 'classic', memo: '', date: '', seed: 3.3, imported: true }, plData, { id });
    if (!pl.spine && pl.color && PALETTE[pl.color]) { pl.spine = PALETTE[pl.color].spine; pl.spineInk = PALETTE[pl.color].spineInk; }
    const i = state.playlists.findIndex(p => p.id === id);
    if (i >= 0) state.playlists[i] = pl; else state.playlists.push(pl);
    savePlaylists();
    const dk = state.deck; const loadedItem = dk.loaded ? state.tracks[dk.idx] : null; const loadedId = loadedItem ? loadedItem.id : null; const loadedSub = dk.subIdx || 0;
    composeTracks();
    if (loadedId) {
      const ni = findShelfIdxById(loadedId);
      if (ni >= 0) { dk.idx = ni; if (loadedItem.kind === 'playlist') dk.subIdx = clamp(loadedSub, 0, Math.max(0, listOfItem(state.tracks[ni]).length - 1)); }
    }
    SHELF.pool.forEach(s => { s.idx = null; }); SHELF.base = -1; SHELF.reflIdx = -1; SHELF.lastPos = -999;
    const newIdx = findShelfIdxById(id);
    if (newIdx >= 0) { SHELF.pos = newIdx; SHELF.target = newIdx; SHELF.vel = 0; updateShelf(true); }
    if (!opts.silent) {
      if (newIdx >= 0 && state.phase === 'idle' && state.power) performSwap(newIdx, { autoplay: false });
      toast('공유받은 믹스테이프를 선반에 꽂았어요');
    }
  }
  // 웹에서 가져온 테이프는 IndexedDB에도 보관해 새로고침 후에도 선반에 남는다
  let idbPromise = null;
  function idbOpen() {
    if (idbPromise) return idbPromise;
    idbPromise = new Promise(res => {
      try {
        if (!window.indexedDB) return res(null);
        const req = indexedDB.open('tapeDiary.tapefiles.v1', 1);
        req.onupgradeneeded = () => { try { if (!req.result.objectStoreNames.contains('tapes')) req.result.createObjectStore('tapes'); } catch (e) {} };
        req.onsuccess = () => res(req.result);
        req.onerror = () => res(null);
      } catch (e) { res(null); }
    });
    return idbPromise;
  }
  async function idbPutTape(id, bundle) { const db = await idbOpen(); if (!db) return; try { const tx = db.transaction('tapes', 'readwrite'); tx.objectStore('tapes').put(bundle, id); } catch (e) {} }
  async function idbGetAllTapes() {
    const db = await idbOpen(); if (!db) return [];
    return new Promise(res => {
      try {
        const tx = db.transaction('tapes', 'readonly'); const store = tx.objectStore('tapes');
        const rv = store.getAll(); const rk = store.getAllKeys();
        tx.oncomplete = () => res((rv.result || []).map((v, i) => ({ id: (rk.result || [])[i], bundle: v })));
        tx.onerror = () => res([]);
      } catch (e) { res([]); }
    });
  }
  async function idbDeleteTape(id) { const db = await idbOpen(); if (!db) return; try { db.transaction('tapes', 'readwrite').objectStore('tapes').delete(id); } catch (e) {} }
  async function importTapeFile(file) {
    if (!file) return;
    try {
      const text = await file.text();
      const bundle = parseTapeBundle(JSON.parse(text));
      await importTapeData(bundle);
    } catch (e) { toast('이 파일은 테이프 파일(.tapediary)이 아니에요'); }
  }

  // ──────────────────────────── 토스트 ────────────────────────────
  let toastTimer = null;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.hidden = false;
    requestAnimationFrame(() => toastEl.classList.add('is-show'));
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('is-show');
      toastTimer = setTimeout(() => { toastEl.hidden = true; }, 300);
    }, 2400);
  }

  // ──────────────────────────── 전원 ────────────────────────────
  let powerExitTimer = null;
  function setPower(on) {
    on = !!on;
    if (state.power === on) return;
    state.power = on;
    app.classList.toggle('power-off', !on);
    btnPower.classList.toggle('is-on', on);
    btnPower.setAttribute('aria-checked', String(on));
    sfx.unlock();
    sfx.click(on ? 1.3 : 0.72);
    vib(8);
    if (powerExitTimer) { clearTimeout(powerExitTimer); powerExitTimer = null; }
    if (!on) {
      // 전원 끄기: 재생·서비스 정리 뒤 종료 (Android) / 웹은 닫기 시도 후 꺼진 상태 유지
      if (state.sleep.endsAt) { state.sleep.endsAt = 0; state.sleep.min = 0; updateSleepUI(); }
      const wcur = currentTrack();
      if (windCtx) {
        windCtx = null; sfx.windStop(true);
        if (wcur && wcur.url) { audioEngine.setRate(1); audioEngine.seek(state.deck.position / 1000); audioEngine.pause(); }
        if (wcur && wcur.native && nativePlayer) { try { nativePlayer.seekTo(Math.round(state.deck.position)); nativePlayer.pause(); } catch (e) {} }
        state.deck.status = 'paused'; sfx.setMotor(false); updateButtons();
      }
      if (state.deck.status === 'playing') pausePlayback();
      if (state.deck.status === 'ff' || state.deck.status === 'rw') { state.deck.status = 'paused'; updateButtons(); }
      try { sfx.setHiss(false); } catch (e) {}
      sfx.setNativePlayback(false);
      if (state.native && nativePlayer) {
        // 짧은 전원 꺼짐 잔상(LED·VFD 0.2초) 뒤 앱 종료
        powerExitTimer = setTimeout(() => {
          powerExitTimer = null;
          try { if (state.deck.loaded) nativePlayer.stop(); } catch (e) {}
          try { if (typeof nativePlayer.exitApp === 'function') nativePlayer.exitApp(); } catch (e) {}
        }, 420);
      } else {
        setTimeout(() => {
          try { window.close(); } catch (e) {}
          setTimeout(() => { if (!state.power) toast('전원을 껐어요 · 브라우저 탭은 직접 닫아 주세요'); }, 220);
        }, 300);
      }
    } else {
      applyVolume(1);
      refreshVfd(true);
      syncHiss();
    }
  }

  // ──────────────────────────── 키 눌림 물리 (3px 하강 · 베젤 1px · 스프링 복귀) ────────────────────────────
  function bezelSync() {
    const anyDown = !!document.querySelector('.key.is-down');
    bezelEl.classList.toggle('is-pressed', anyDown);
  }
  function keyDown(btn) {
    if (!btn || btn.classList.contains('is-down')) return;
    btn.classList.add('is-down');
    bezelSync();
  }
  function keyUp(btn) {
    if (!btn) return;
    btn.classList.remove('is-down');
    bezelSync();
  }
  function holdKey(btn) { keyDown(btn); }

  function bindTapKey(btn, onAct, opts) {
    opts = opts || {};
    btn.addEventListener('pointerdown', e => {
      if (!state.power) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      sfx.unlock();
      keyDown(btn);
      sfx.click(opts.gain || 0.8);
      vib(5);
    });
    const up = () => { if (!opts.keepHoldWhen || !opts.keepHoldWhen()) keyUp(btn); };
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && e.buttons === 0) up(); });
    btn.addEventListener('click', e => {
      if (!state.power) return;
      if (e.detail === 0) { sfx.unlock(); sfx.click(opts.gain || 0.8); } // 키보드 활성화
      onAct();
    });
  }

  function pulseStopLight() {
    btnStop.classList.add('is-lit');
    setTimeout(() => btnStop.classList.remove('is-lit'), 140);
  }

  let ejectHold = false;
  function doEjectWithHold() {
    if (state.phase !== 'idle' || !state.deck.loaded || !state.power) return;
    ejectHold = true;
    holdKey(btnEject);
    ejectSequence().finally(() => {
      ejectHold = false;
      setTimeout(() => { if (!ejectHold) keyUp(btnEject); }, 40);
    });
  }

  function bindHoldButton(btn, dir) {
    let active = false;
    const down = e => {
      if (active || state.phase !== 'idle' || !state.deck.loaded || !state.power) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      active = true;
      try { btn.setPointerCapture(e.pointerId); } catch (err) {}
      keyDown(btn);
      sfx.unlock(); sfx.click(0.72); vib(5);
      startWind(dir);
    };
    const up = () => {
      if (!active) return;
      active = false;
      keyUp(btn);
      if (windCtx) endWind();
    };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('lostpointercapture', up);
    btn.addEventListener('keydown', e => {
      if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && !active) {
        if (!state.power || state.phase !== 'idle' || !state.deck.loaded) return;
        e.preventDefault(); active = true; keyDown(btn); sfx.unlock(); sfx.click(0.72); startWind(dir);
      }
    });
    btn.addEventListener('keyup', e => {
      if ((e.key === ' ' || e.key === 'Enter') && active) { active = false; keyUp(btn); if (windCtx) endWind(); }
    });
  }

  function bindEvents() {
    document.addEventListener('pointerdown', () => sfx.unlock(), { capture: true, passive: true });
    document.addEventListener('click', () => sfx.unlock(), { capture: true, passive: true });

    // 전원
    btnPower.addEventListener('click', () => setPower(!state.power));

    // 선반
    shelfStageEl.addEventListener('pointerdown', onStageDown);
    bayEl.addEventListener('pointerdown', onBayDown);
    window.addEventListener('pointermove', e => {
      if (onStageMove(e)) return;
      if (onBayMove(e)) return;
    }, { passive: false });
    window.addEventListener('pointerup', e => { onStageUp(e); onBayUp(e); });
    window.addEventListener('pointercancel', e => {
      if (shDrag && e.pointerId === shDrag.pid) {
        const d = shDrag; shDrag = null;
        if (d.mode === 'scroll') { SHELF.dragging = false; SHELF.vel = 0; SHELF.target = clamp(Math.round(SHELF.pos), 0, state.tracks.length - 1); }
        if (d.mode === 'lift' || d.mode === 'drop') SHELF.liftActive = false;
      }
      if (bayDrag && e.pointerId === bayDrag.pid) bayDrag = null;
    });

    // 상단 이전/다음 곡 버튼 (갈아끼는 모션과 함께 이동)
    const navPrev = $('#nav-prev'), navNext = $('#nav-next');
    if (navPrev) navPrev.addEventListener('click', () => skipTrack(-1));
    if (navNext) navNext.addEventListener('click', () => skipTrack(1));
    ['#nav-prev', '#nav-next'].forEach(sel => {
      const b = $(sel); if (!b) return;
      b.addEventListener('pointerdown', () => { if (state.power) b.classList.add('is-down'); });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => b.addEventListener(ev, () => b.classList.remove('is-down')));
    });

    // 설정
    $('#btn-settings').addEventListener('click', () => openSettings(false));
    $('#set-close').addEventListener('click', closeSettings);
    $('#set-case').addEventListener('click', () => {
      sfx.unlock(); sfx.click(0.5);
      openCase(clamp(Math.round(SHELF.pos), 0, state.tracks.length - 1));
    });
    labelInputEl.addEventListener('input', e => {
      const ci = clamp(Math.round(SHELF.pos), 0, state.tracks.length - 1);
      const t = state.tracks[ci]; if (!t) return;
      const cur = labelStore[t.id] || {};
      labelStore[t.id] = Object.assign({}, cur, { title: e.target.value });
      saveLabels(); refreshTrackLabel(t.id);
    });
    if (labelMemoEl) labelMemoEl.addEventListener('input', e => {
      const ci = clamp(Math.round(SHELF.pos), 0, state.tracks.length - 1);
      const t = state.tracks[ci]; if (!t) return;
      setLabelField(t.id, 'memo', e.target.value); refreshTrackLabel(t.id);
    });
    if (labelDateEl) labelDateEl.addEventListener('input', e => {
      const ci = clamp(Math.round(SHELF.pos), 0, state.tracks.length - 1);
      const t = state.tracks[ci]; if (!t) return;
      setLabelField(t.id, 'date', e.target.value); refreshTrackLabel(t.id);
    });
    // 재생 토글 (셔플 · 한 곡 반복 · 테이프 히스)
    const toggleSetting = (key, labelOn, labelOff) => {
      state.settings[key] = !state.settings[key];
      saveSettings(); updateSettingsUI();
      sfx.unlock(); sfx.click(state.settings[key] ? 0.9 : 0.55); vib(5);
      if (key === 'hiss') syncHiss();
      if ((key === 'shuffle' || key === 'repeatOne') && state.native && nativePlayer && typeof nativePlayer.setPlaybackOptions === 'function') {
        try { nativePlayer.setPlaybackOptions(!!state.settings.shuffle, !!state.settings.repeatOne); } catch (e) {}
      }
      toast(state.settings[key] ? labelOn : labelOff);
    };
    $('#set-shuffle').addEventListener('click', () => toggleSetting('shuffle', '랜덤 셔플 켜짐 · 다음 곡을 무작위로 골라요', '랜덤 셔플 꺼짐'));
    $('#set-repeat').addEventListener('click', () => toggleSetting('repeatOne', '한 곡 반복 켜짐 · 지금 곡을 다시 재생해요', '한 곡 반복 꺼짐'));
    $('#set-hiss').addEventListener('click', () => toggleSetting('hiss', '아날로그 테이프 히스 켜짐', '아날로그 테이프 히스 꺼짐'));
    // 취침 타이머
    const seg = $('#sleep-seg');
    if (seg) seg.addEventListener('click', e => {
      const b = e.target.closest('.seg-opt'); if (!b) return;
      sfx.unlock(); sfx.click(0.6); vib(5);
      setSleepTimer(Number(b.dataset.min) || 0);
    });
    // 믹스테이프 · 테이프 파일 가져오기
    const setPl = $('#set-playlist');
    if (setPl) setPl.addEventListener('click', () => { sfx.unlock(); sfx.click(0.5); openPlaylistEditor(null); });
    const openTapePicker = () => { if (!tapeInputEl) return; sfx.unlock(); sfx.click(0.45); try { tapeInputEl.value = ''; tapeInputEl.click(); } catch (e) {} };
    const setImp = $('#set-import-tape');
    if (setImp) setImp.addEventListener('click', () => { closeSettings(); setTimeout(openTapePicker, 60); });
    if (tapeInputEl) tapeInputEl.addEventListener('change', e => {
      const f = e.target.files && e.target.files[0];
      if (f) importTapeFile(f);
    });
    $('#swatches').addEventListener('click', e => {
      const sw = e.target.closest('.swatch'); if (!sw) return;
      const ci = clamp(Math.round(SHELF.pos), 0, state.tracks.length - 1);
      const t = state.tracks[ci]; if (!t) return;
      const cur = labelStore[t.id] || {};
      if (cur.color === sw.dataset.color) delete cur.color; else cur.color = sw.dataset.color;
      labelStore[t.id] = cur;
      saveLabels();
      $$('.swatch').forEach(b => b.classList.toggle('is-sel', (labelOf(t).color || '') === b.dataset.color));
      refreshTrackLabel(t.id);
      sfx.unlock(); sfx.click(0.5);
    });

    // 케이스 모달
    $('#modal-close').addEventListener('click', closeCase);
    modalEl.addEventListener('click', e => { if (e.target && e.target.dataset && e.target.dataset.close) closeCase(); });
    if (caseMemoEl) caseMemoEl.addEventListener('input', e => {
      const t = state.tracks[state.caseIdx]; if (!t) return;
      setLabelField(t.id, 'memo', e.target.value); refreshTrackLabel(t.id);
    });
    if (caseDateEl) caseDateEl.addEventListener('input', e => {
      const t = state.tracks[state.caseIdx]; if (!t) return;
      setLabelField(t.id, 'date', e.target.value); refreshTrackLabel(t.id);
    });
    const lrcLoadBtn = $('#case-lrc-load'), lrcClearBtn = $('#case-lrc-clear');
    if (lrcLoadBtn) lrcLoadBtn.addEventListener('click', () => {
      if (lrcInputEl) { try { lrcInputEl.value = ''; lrcInputEl.click(); } catch (e) {} }
      sfx.unlock(); sfx.click(0.45);
    });
    if (lrcClearBtn) lrcClearBtn.addEventListener('click', () => {
      const t = state.tracks[state.caseIdx]; if (!t) return;
      saveLyricsFor(t.id, '', 'clear');
      renderCaseLyrics(t);
      toast('이 곡의 가사를 지웠어요');
    });
    if (lrcInputEl) lrcInputEl.addEventListener('change', async e => {
      const f = e.target.files && e.target.files[0];
      const t = state.tracks[state.caseIdx];
      if (!f || !t) return;
      try {
        const text = await f.text();
        saveLyricsFor(t.id, text, 'file');
        renderCaseLyrics(t);
        updateLyricChip(performance.now() + 1000);
        toast('“' + (f.name || '.lrc') + '” 가사를 이 곡에 연결했어요');
      } catch (err) { toast('가사 파일을 읽을 수 없어요'); }
    });
    // 재생 중 가사 칩을 누르면 속지(케이스) 열기
    if (lyricChipEl) lyricChipEl.addEventListener('click', () => {
      if (!state.deck.loaded) return;
      sfx.unlock(); sfx.click(0.4);
      openCase(clamp(state.deck.idx, 0, state.tracks.length - 1));
    });
    // 믹스테이프 편집 모달
    if (plEditorEl) {
      $('#pl-close').addEventListener('click', closePlaylistEditor);
      $('#pl-cancel').addEventListener('click', closePlaylistEditor);
      plEditorEl.addEventListener('click', e => { if (e.target && e.target.dataset && e.target.dataset.closePl) closePlaylistEditor(); });
      $('#pl-save').addEventListener('click', () => { sfx.unlock(); sfx.click(0.8); savePlaylistFromEditor(); });
      const plSaveFile = $('#pl-savefile');
      if (plSaveFile) plSaveFile.addEventListener('click', () => {
        if (!state.plEditId) return;
        const id = state.plEditId;
        sfx.unlock(); sfx.click(0.6);
        // 편집 중인 내용을 먼저 저장하고, 그 테이프를 파일로 저장한다
        savePlaylistFromEditor();
        if (!plEditorEl.hidden) return; // 수록곡이 없어 저장되지 않은 경우
        const idx = state.tracks.findIndex(t => t.kind === 'playlist' && t.id === id);
        if (idx >= 0) savePlaylistTape(idx);
      });
      $('#pl-delete').addEventListener('click', () => {
        if (!state.plEditId) return;
        const id = state.plEditId; sfx.unlock(); sfx.click(0.5);
        deletePlaylistById(id);
      });
      const coverPick = $('#pl-cover-pick'), coverInput = $('#pl-cover-input'), coverClear = $('#pl-cover-clear');
      if (coverPick && coverInput) coverPick.addEventListener('click', () => {
        sfx.unlock(); sfx.click(0.45);
        try { coverInput.value = ''; coverInput.click(); } catch (e) {}
      });
      if (coverInput) coverInput.addEventListener('change', async e => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        toast('배경 사진을 준비하는 중이에요…');
        try {
          const data = await fileToPlaylistCover(f);
          state.plCover = data;
          renderPlaylistEditor();
          toast('배경 사진을 적용했어요 · 저장을 누르면 반영돼요');
        } catch (err) {
          toast('사진을 불러올 수 없어요');
        }
        try { coverInput.value = ''; } catch (e) {}
      });
      if (coverClear) coverClear.addEventListener('click', () => {
        state.plCover = null;
        renderPlaylistEditor();
        sfx.unlock(); sfx.click(0.4);
      });
    }

    // 전송 버튼 5개
    bindTapKey(btnPlay, () => togglePlay(), { gain: 0.85 });
    bindTapKey(btnStop, () => {
      if (state.phase !== 'idle' || !state.deck.loaded) return;
      stopPlayback();
      pulseStopLight();
    }, { gain: 0.85 });
    bindTapKey(btnEject, () => doEjectWithHold(), { gain: 0.8, keepHoldWhen: () => state.phase === 'ejecting' });
    bindHoldButton(btnRew, 'rw');
    bindHoldButton(btnFf, 'ff');

    // 키보드
    document.addEventListener('keydown', e => {
      if (plEditorEl && !plEditorEl.hidden) { if (e.key === 'Escape') closePlaylistEditor(); return; }
      if (!modalEl.hidden) { if (e.key === 'Escape') closeCase(); return; }
      if (state.settingsOpen) { if (e.key === 'Escape') closeSettings(); return; }
      if (e.target && e.target.tagName === 'INPUT') return;
      const maxI = state.tracks.length - 1;
      if (e.key === 'ArrowLeft' && state.phase === 'idle') { sfx.unlock(); sfx.click(0.35); SHELF.target = clamp(Math.round(SHELF.pos) - 1, 0, maxI); }
      if (e.key === 'ArrowRight' && state.phase === 'idle') { sfx.unlock(); sfx.click(0.35); SHELF.target = clamp(Math.round(SHELF.pos) + 1, 0, maxI); }
      if (e.key === ' ' && state.phase === 'idle') { e.preventDefault(); sfx.unlock(); sfx.click(0.8); togglePlay(); }
      if ((e.key === 'Escape' || e.key === 'Backspace') && state.phase === 'idle' && state.deck.loaded) { e.preventDefault(); doEjectWithHold(); }
      if ((e.key === 'p' || e.key === 'P') && !e.repeat) setPower(!state.power);
    });

    // 재질 테마 (SILVER ↔ METAL)
    $$('.theme-opt').forEach(b => b.addEventListener('click', () => toggleTheme(b.dataset.theme)));

    // 기기 파일로 음악 추가 (+ 음악·테이프)
    const openPicker = () => {
      if (!fileInputEl) return;
      sfx.unlock(); sfx.click(0.45);
      try { fileInputEl.value = ''; fileInputEl.click(); } catch (e) {}
    };
    if (addBtnEl) addBtnEl.addEventListener('click', () => {
      if (state.native) openTapePicker(); else openPicker();
    });
    const setAdd = $('#set-add');
    if (setAdd) setAdd.addEventListener('click', () => { closeSettings(); setTimeout(openPicker, 60); });
    const setPerm = $('#set-perm');
    if (setPerm) setPerm.addEventListener('click', () => {
      try { if (nativePlayer) nativePlayer.requestPermission(); } catch (e) {}
      toast('음악 접근 권한을 확인해요');
    });
    if (fileInputEl) fileInputEl.addEventListener('change', e => {
      const fs = Array.from(e.target.files || []);
      if (!fs.length) return;
      const tapes = fs.filter(f => /\.tapediary$/i.test(f.name || ''));
      const audios = fs.filter(f => !/\.tapediary$/i.test(f.name || ''));
      tapes.forEach(f => importTapeFile(f));
      if (audios.length) importAudioFiles(audios);
    });
    // 앱이 백그라운드/잠금에서 돌아오면 네이티브 상태와 동기화
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        stopNativePolling();
        if (state.native) sfx.suspendIfIdle();
      } else {
        syncFromNative();
        if (state.native) startNativePolling();
      }
    });
    window.addEventListener('focus', () => syncFromNative());

    window.addEventListener('pagehide', () => {
      state.tracks.forEach(t => {
        if (t.url) { try { URL.revokeObjectURL(t.url); } catch (e) {} }
        if (t.coverUrl && String(t.coverUrl).indexOf('blob:') === 0) { try { URL.revokeObjectURL(t.coverUrl); } catch (e) {} }
      });
    });

    window.addEventListener('resize', () => { fitStage(); SHELF.lastPos = -999; updateShelf(true); });
  }

  // ──────────────────────────── 재질 테마 (SILVER 기본 · METAL 다크 건메탈) ────────────────────────────
  function getStoredTheme() {
    try { return localStorage.getItem(THEME_KEY) === 'metal' ? 'metal' : 'silver'; } catch (e) { return 'silver'; }
  }
  function applyTheme(theme, opts) {
    const t = theme === 'metal' ? 'metal' : 'silver';
    state.theme = t;
    try {
      if (t === 'metal') document.documentElement.setAttribute('data-theme', 'metal');
      else document.documentElement.removeAttribute('data-theme');
    } catch (e) {}
    $$('.theme-opt').forEach(b => {
      const sel = b.dataset.theme === t;
      b.classList.toggle('is-sel', sel);
      b.setAttribute('aria-pressed', String(sel));
    });
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', t === 'metal' ? '#25282d' : '#eceef1');
    try { localStorage.setItem(THEME_KEY, t); } catch (e) {}
    if (state.native && nativePlayer && typeof nativePlayer.setTheme === 'function') {
      try { nativePlayer.setTheme(t); } catch (e) {}
    }
    if (opts && opts.silent) return;
  }
  function toggleTheme(theme) {
    const t = theme === 'metal' ? 'metal' : 'silver';
    if (state.theme === t) return;
    applyTheme(t);
    sfx.unlock(); sfx.click(0.5); vib(6);
  }

  // ──────────────────────────── 기기 파일 음악 넣기 (메타데이터 · 커버 · 가사 · 인코딩 보정) ────────────────────────────
  let fileSeq = 0;
  function cleanTag(v) {
    if (v == null) return '';
    let s = String(v).replace(/\u0000/g, '').replace(/[\u0001-\u001F\u007F]/g, ' ').replace(/\uFFFD/g, '').trim();
    try { s = s.normalize('NFC'); } catch (e) {}
    return s;
  }
  // CP949/EUC-KR 태그가 라틴1로 잘못 읽혀 깨진 문자열(예: ÇÑ¼ö)을 원래 한글로 되돌린다
  function fixMojibakeStr(s) {
    s = cleanTag(s);
    if (!s) return s;
    if (/[\uAC00-\uD7A3]/.test(s)) return s; // 이미 한글이 있으면 통과
    if (!/[\u0080-\u00FF]/.test(s)) return s;
    try {
      const bytes = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); if (c > 0xFF) return s; bytes[i] = c; }
      const dec = new TextDecoder('euc-kr', { fatal: true }).decode(bytes);
      if (/[\uAC00-\uD7A3\u3131-\u318E]/.test(dec)) return cleanTag(dec);
    } catch (e) {}
    return s;
  }
  function decodeId3Bytes(bytes, enc) {
    try {
      if (!bytes || !bytes.length) return '';
      const TD = window.TextDecoder;
      if (enc === 1 || enc === 2) {
        let be = enc === 2;
        let off = 0;
        if (bytes.length >= 2) {
          if (bytes[0] === 0xFF && bytes[1] === 0xFE) { be = false; off = 2; }
          else if (bytes[0] === 0xFE && bytes[1] === 0xFF) { be = true; off = 2; }
        }
        if (enc === 1 && bytes.length >= 2 && bytes[0] !== 0xFF && bytes[1] !== 0xFE) be = false;
        const u8 = bytes.subarray(off);
        const dec = new TD(be ? 'utf-16be' : 'utf-16le');
        return cleanTag(dec.decode(u8).replace(/\u0000+$/g, ''));
      }
      if (enc === 3) { return cleanTag(new TD('utf-8').decode(bytes)); }
      // enc 0: 원래 ISO-8859-1이지만 한국 MP3는 CP949/EUC-KR 바이트를 그대로 넣은 경우가 많다
      let hasHi = false;
      for (let i = 0; i < bytes.length; i++) if (bytes[i] >= 0x80) { hasHi = true; break; }
      if (hasHi && TD) {
        try {
          const kr = new TD('euc-kr', { fatal: true }).decode(bytes);
          if (/[\uAC00-\uD7A3\u3131-\u318E]/.test(kr)) return cleanTag(kr);
        } catch (e) {}
        try { return cleanTag(new TD('windows-1252').decode(bytes)); } catch (e) {}
      }
      let s = '';
      for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
      return cleanTag(s);
    } catch (e) { return ''; }
  }
  function syncsafe(b, o) { return ((b[o] & 0x7F) << 21) | ((b[o + 1] & 0x7F) << 14) | ((b[o + 2] & 0x7F) << 7) | (b[o + 3] & 0x7F); }
  function parseId3v2(buffer) {
    const b = new Uint8Array(buffer);
    const out = { title: '', artist: '', album: '', lyrics: '' };
    if (b.length < 10 || b[0] !== 0x49 || b[1] !== 0x44 || b[2] !== 0x33) return out;
    const ver = b[3];
    const flags = b[5];
    const size = syncsafe(b, 6);
    let pos = 10;
    if (flags & 0x40) { // 확장 헤더 건너뛰기
      if (ver === 4) pos += syncsafe(b, pos);
      else pos += 4 + ((b[pos] << 24) | (b[pos + 1] << 16) | (b[pos + 2] << 8) | b[pos + 3]);
    }
    const end = Math.min(b.length, 10 + size);
    const readTextFrame = (data) => {
      if (!data.length) return '';
      const enc = data[0];
      let s = decodeId3Bytes(data.subarray(1), enc);
      return s.replace(/\u0000+/g, ' / ').replace(/\s+\/\s+$/g, '').trim();
    };
    let guard = 0;
    while (pos < end - 6 && guard++ < 2000) {
      let id, fsz;
      if (ver === 2) {
        id = String.fromCharCode(b[pos], b[pos + 1], b[pos + 2]);
        fsz = (b[pos + 3] << 16) | (b[pos + 4] << 8) | b[pos + 5];
        pos += 6;
      } else {
        id = String.fromCharCode(b[pos], b[pos + 1], b[pos + 2], b[pos + 3]);
        fsz = ver === 4 ? syncsafe(b, pos + 4) : ((b[pos + 4] << 24) | (b[pos + 5] << 16) | (b[pos + 6] << 8) | b[pos + 7]);
        pos += 10;
      }
      if (!/^[A-Z0-9]{3,4}$/.test(id) || fsz <= 0 || pos + fsz > b.length) break;
      const data = b.subarray(pos, pos + fsz);
      pos += fsz;
      try {
        if (id === 'TIT2' || id === 'TT2') out.title = readTextFrame(data);
        else if (id === 'TPE1' || id === 'TP1') out.artist = readTextFrame(data);
        else if (id === 'TALB' || id === 'TAL') out.album = readTextFrame(data);
        else if (id === 'USLT' || id === 'ULT') {
          const enc = data[0];
          let p = 4; // enc(1) + lang(3)
          if (enc === 1 || enc === 2) {
            while (p + 1 < data.length && !(data[p] === 0 && data[p + 1] === 0)) p += 2;
            p += 2;
          } else {
            while (p < data.length && data[p] !== 0) p++;
            p += 1;
          }
          const ly = decodeId3Bytes(data.subarray(Math.min(p, data.length)), enc);
          if (ly && !out.lyrics) out.lyrics = ly;
        }
      } catch (e) {}
    }
    return out;
  }
  function parseId3v1(buffer) {
    const b = new Uint8Array(buffer);
    const out = { title: '', artist: '', album: '' };
    if (b.length < 128 || b[0] !== 0x54 || b[1] !== 0x41 || b[2] !== 0x47) return out;
    const dec = (start, len) => decodeId3Bytes(b.subarray(start, start + len), 0).replace(/\u0000+/g, '').trim();
    out.title = dec(3, 30); out.artist = dec(33, 30); out.album = dec(63, 30);
    return out;
  }
  async function readId3Smart(file) {
    const out = { title: '', artist: '', album: '', lyrics: '' };
    try {
      const head = new Uint8Array(await file.slice(0, Math.min(file.size || 0, 900000)).arrayBuffer());
      if (head.length >= 10 && head[0] === 0x49 && head[1] === 0x44 && head[2] === 0x33) {
        const v2 = parseId3v2(head.buffer);
        Object.assign(out, { title: v2.title || '', artist: v2.artist || '', album: v2.album || '', lyrics: v2.lyrics || '' });
      }
      if ((!out.title || !out.artist) && (file.size || 0) > 128) {
        const tail = new Uint8Array(await file.slice(Math.max(0, file.size - 128)).arrayBuffer());
        const v1 = parseId3v1(tail.buffer);
        out.title = out.title || v1.title; out.artist = out.artist || v1.artist; out.album = out.album || v1.album;
      }
    } catch (e) {}
    return out;
  }
  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return Math.abs(h);
  }
  function readAudioTags(file) {
    return new Promise(resolve => {
      const out = { title: '', artist: '', album: '', pictureUrl: null, lyrics: '' };
      let settled = false;
      let pending = 2;
      const doneOne = () => { pending--; if (pending <= 0) finish(); };
      const finish = () => { if (!settled) { settled = true; resolve(out); } };
      // 1) 자체 ID3 파서 (CP949/EUC-KR · UTF-8 · UTF-16 정확 디코딩 + USLT 가사)
      readId3Smart(file).then(smart => {
        try {
          if (smart.title) out.title = smart.title;
          if (smart.artist) out.artist = smart.artist;
          if (smart.album) out.album = smart.album;
          if (smart.lyrics) out.lyrics = smart.lyrics;
        } catch (e) {}
        doneOne();
      }).catch(doneOne);
      // 2) jsmediatags (MP4 covr · FLAC PICTURE · MP3 APIC)
      const jmt = window.jsmediatags;
      if (!jmt || typeof jmt.read !== 'function') { doneOne(); return; }
      try {
        jmt.read(file, {
          onSuccess(tag) {
            try {
              const t = (tag && tag.tags) || {};
              if (!out.title) out.title = fixMojibakeStr(t.title);
              if (!out.artist) out.artist = fixMojibakeStr(t.artist || t.TPE1 || t.aART);
              if (!out.album) out.album = fixMojibakeStr(t.album);
              if (!out.lyrics && t.lyrics) out.lyrics = cleanTag(typeof t.lyrics === 'string' ? t.lyrics : (t.lyrics.lyrics || t.lyrics.text || ''));
              const pic = t.picture;
              if (pic && pic.data && pic.data.length) {
                const bytes = pic.data instanceof Uint8Array ? pic.data : Uint8Array.from(pic.data, b => Number(b) & 255);
                let fmt = String(pic.format || 'image/jpeg').toLowerCase();
                if (fmt === 'jpg') fmt = 'jpeg';
                if (fmt.indexOf('image/') !== 0) fmt = 'image/' + fmt;
                const blob = new Blob([bytes], { type: fmt });
                if (blob.size > 0) out.pictureUrl = URL.createObjectURL(blob);
              }
            } catch (e) {}
            doneOne();
          },
          onError() { doneOne(); }
        });
      } catch (e) { doneOne(); }
      setTimeout(finish, 4500);
    });
  }
  function probeDurationMs(url) {
    return new Promise(resolve => {
      let done = false;
      const a = new Audio();
      const finish = d => {
        if (done) return; done = true;
        try { a.removeAttribute('src'); a.load(); } catch (e) {}
        resolve(d > 0 && isFinite(d) ? d : 0);
      };
      try { a.preload = 'metadata'; } catch (e) {}
      a.addEventListener('loadedmetadata', () => finish(a.duration * 1000));
      a.addEventListener('error', () => finish(0));
      setTimeout(() => finish(a.duration * 1000), 3500);
      try { a.src = url; } catch (e) { finish(0); }
    });
  }
  async function buildUserTrack(file) {
    const url = URL.createObjectURL(file);
    const tags = await readAudioTags(file);
    const durationMs = Math.round(await probeDurationMs(url));
    const baseName = cleanTag(file.name.replace(/\.[^.]+$/, ''));
    const title = cleanTag(tags.title) || baseName || '제목 없음';
    const artist = cleanTag(tags.artist) || '알 수 없는 아티스트';
    const hash = hashStr(title + '|' + artist);
    const pal = PALETTE[PALETTE_KEYS[hash % PALETTE_KEYS.length]];
    const artKeys = ['endworld', 'breathe', 'wink', 'summer', 'alley', 'drive', 'snow'];
    const id = 'file-' + (++fileSeq) + '-' + hash.toString(36);
    if (tags.lyrics) saveLyricsFor(id, tags.lyrics, 'embedded');
    return {
      id,
      title, artist, album: cleanTag(tags.album || ''),
      durationMs,
      coverUrl: tags.pictureUrl || null,
      url, fileName: file.name, fileSize: file.size,
      art: artKeys[hash % artKeys.length],
      spine: pal.spine, spineInk: pal.spineInk,
      shelfProgress: 0.16 + ((hash % 60) / 100),
      seed: 1 + ((hash % 97) / 10) * 1.7,
      user: true,
      lyrics: tags.lyrics || ''
    };
  }
  async function importAudioFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length || state.importing) return;
    state.importing = true;
    const stage = $('#stage');
    if (stage) stage.classList.add('is-importing');
    try {
      const added = [];
      for (const file of files) {
        try { const tr = await buildUserTrack(file); if (tr) added.push(tr); } catch (e) {}
      }
      if (!added.length) { toast('읽을 수 있는 음악 파일이 없었어요'); return; }
      const dk = state.deck;
      const oldLoaded = dk.loaded ? state.tracks[dk.idx] : null;
      const oldSub = dk.subIdx || 0;
      if (oldLoaded && oldLoaded.demo) stopPlayback();
      if (oldLoaded) audioEngine.clear();
      if (state.native) {
        state.baseTracks = added.concat(state.baseTracks);
        composeTracks();
      } else {
        state.userTracks = added.concat(state.userTracks);
        composeTracks();
      }
      if (dk.loaded && oldLoaded) {
        const ni = findShelfIdxById(oldLoaded.id);
        if (ni >= 0) { dk.idx = ni; dk.subIdx = oldLoaded.kind === 'playlist' ? clamp(oldSub, 0, Math.max(0, listOfItem(state.tracks[ni]).length - 1)) : 0; dk.duration = (currentTrack() && currentTrack().durationMs) || dk.duration; }
      }
      SHELF.pool.forEach(s => { s.idx = null; });
      SHELF.base = -1; SHELF.reflIdx = -1; SHELF.lastPos = -999;
      const firstIdx = findShelfIdxById(added[0].id);
      SHELF.pos = Math.max(0, firstIdx); SHELF.target = Math.max(0, firstIdx); SHELF.vel = 0; SHELF.dragging = false;
      updateShelf(true);
      refreshVfd(true);
      toast(added.length + '곡을 선반에 추가했어요 · 새로고침하면 사라져요');
    } finally {
      state.importing = false;
      if (stage) stage.classList.remove('is-importing');
    }
  }

  // ──────────────────────────── 네이티브 모드 (안드로이드 MediaStore + ExoPlayer · 계약 유지) ────────────────────────────
  function ensureNativeArt(item) {
    if (!item || item.kind === 'playlist' || !item.native || item.coverUrl || item._artTried) return;
    item._artTried = true;
    if (!state.native || !nativePlayer || typeof nativePlayer.getArt !== 'function') return;
    try {
      const art = nativePlayer.getArt(String(item.id));
      if (art) { item.coverUrl = art; refreshTrackLabel(item.id); }
    } catch (e) {}
  }
  function ensureNativeLyrics(item) {
    if (!item || item.kind === 'playlist' || !item.native || item._lyrTried) return;
    item._lyrTried = true;
    if (!state.native || !nativePlayer || typeof nativePlayer.getLyrics !== 'function') return;
    try {
      const raw = nativePlayer.getLyrics(String(item.id));
      if (raw) {
        item.lyrics = raw;
        if (state.modalId === item.id && state.caseIdx >= 0) renderCaseModal();
        updateLyricChip(performance.now() + 1000);
      }
    } catch (e) {}
  }
  function applyNativeTracks(arr) {
    if (!Array.isArray(arr)) return;
    const banner = $('#native-banner');
    const showBanner = msg => { if (banner) { banner.hidden = false; banner.textContent = msg; } };
    if (!arr.length) {
      showBanner('폰에 저장된 음악을 찾는 중이에요 · 접근 권한을 허용하면 폰의 음악이 여기에 나타나요');
      return;
    }
    const artMap = {};
    arr.forEach(x => { if (x && x.albumId && x.art) artMap[String(x.albumId)] = String(x.art); });
    const artKeys = ['endworld', 'breathe', 'wink', 'summer', 'alley', 'drive', 'snow'];
    const prevByRef = {};
    (state.baseTracks || []).forEach(t => { prevByRef[t.id] = t; });
    const tracks = arr.slice(0, 400).map((x, i) => {
      const id = String(x.id);
      const old = prevByRef[id] || {};
      return {
        id,
        title: cleanTag(x.title || '제목 없음') || '제목 없음',
        artist: (x.artist && x.artist !== '<unknown>') ? cleanTag(x.artist) : '알 수 없는 아티스트',
        album: x.album ? cleanTag(x.album) : '',
        albumId: x.albumId ? String(x.albumId) : '',
        durationMs: Number(x.duration) || 0,
        coverUrl: x.art ? String(x.art) : (old.coverUrl || (x.albumId && artMap[String(x.albumId)] ? artMap[String(x.albumId)] : null)),
        art: artKeys[i % 7],
        spine: '#f0f1f1', spineInk: '#45474b',
        native: true,
        imported: !!x.imported,
        lyrics: x.lyrics || old.lyrics || '',
        fileName: x.fileName || old.fileName || '',
        seed: 1 + i * 1.7,
        shelfProgress: 0.16 + ((i * 37) % 60) / 100
      };
    });
    const dk = state.deck;
    const loadedItem = dk.loaded ? state.tracks[dk.idx] : null;
    const loadedId = loadedItem ? loadedItem.id : null;
    const loadedSub = dk.subIdx || 0;
    const wasDemo = !!(loadedItem && loadedItem.demo);
    state.userTracks = [];
    state.demoTracks = [];
    state.baseTracks = tracks;
    composeTracks();
    if (dk.loaded && wasDemo) {
      audioEngine.stop(); audioEngine.clear();
      dk.loaded = false; dk.subIdx = 0; dk.status = 'stopped'; dk.position = 0; dk.els = null; dk.nativeStarted = null;
      bayTape.innerHTML = ''; bayTape.classList.remove('is-in');
      updateButtons();
    } else if (dk.loaded && loadedId) {
      const ni = findShelfIdxById(loadedId);
      if (ni >= 0) {
        dk.idx = ni;
        if (loadedItem.kind === 'playlist') dk.subIdx = clamp(loadedSub, 0, Math.max(0, listOfItem(state.tracks[ni]).length - 1));
        const pl = currentTrack();
        dk.duration = (pl && pl.durationMs) || dk.duration;
        setDeckContent(ni, dk.duration ? clamp(dk.position / dk.duration, 0, 1) : 0);
        bayTape.classList.add('is-in');
      } else {
        dk.loaded = false; dk.els = null; dk.nativeStarted = null;
        bayTape.innerHTML = ''; bayTape.classList.remove('is-in');
        updateButtons();
      }
    }
    const sel = dk.loaded ? clamp(dk.idx, 0, Math.max(0, state.tracks.length - 1)) : 0;
    SHELF.pos = sel; SHELF.target = sel; SHELF.vel = 0; SHELF.dragging = false;
    SHELF.base = -1; SHELF.reflIdx = -1; SHELF.lastPos = -999;
    SHELF.pool.forEach(s => { s.idx = null; });
    if (banner) banner.hidden = true;
    updateShelf(true);
    if (dk.loaded) refreshVfd(true);
    else showEmptyVfd({ animate: false });
  }
  function onNativeState(o) {
    if (!o || !state.native) return;
    const dk = state.deck;
    if (windCtx) return;
    const s = String(o.status || '');
    sfx.setNativePlayback(s === 'playing' || s === 'buffering');
    const tid = o.trackId ? String(o.trackId) : '';
    if (tid && dk.loaded) {
      const item = currentItem();
      const cur = currentTrack();
      if (item && cur && cur.id !== tid) {
        if (state.phase === 'idle') {
          if (item.kind === 'playlist') {
            const list = listOfItem(item);
            const si = list.findIndex(t => t.id === tid);
            if (si >= 0) performSwap(dk.idx, { subIdx: si, fromNative: true, keepItem: true, nativeTrackId: tid });
          } else {
            const idx = findShelfIdxById(tid);
            if (idx >= 0) { SHELF.target = idx; performSwap(idx, { fromNative: true, nativeTrackId: tid }); }
          }
        }
        if (currentTrack() && currentTrack().id !== tid) return;
      }
    }
    if (!dk.loaded) return;
    const cur = currentTrack(); if (!cur) return;
    if (tid && cur.id !== tid) return;
    if (typeof o.duration === 'number' && o.duration > 0) dk.duration = o.duration;
    if (typeof o.position === 'number' && s !== 'stopped') dk.position = clamp(o.position, 0, dk.duration || o.position);
    if (s === 'playing' || s === 'buffering') {
      if (dk.status !== 'playing') { dk.status = 'playing'; sfx.setMotor(true); syncHiss(); }
    } else if (s === 'paused') {
      if (dk.status !== 'paused') { dk.status = 'paused'; sfx.setMotor(false); syncHiss(); }
    } else if (s === 'ended') {
      if (dk.status !== 'ended') {
        dk.status = 'ended';
        if (dk.duration > 0) dk.position = dk.duration;
        sfx.setMotor(false); sfx.click(0.9); syncHiss();
      }
    } else if (s === 'stopped') {
      dk.status = 'stopped'; dk.position = 0; sfx.setMotor(false); syncHiss();
    }
    updateButtons();
  }
  let nativeTimer = null;
  function stopNativePolling() {
    if (nativeTimer) { clearInterval(nativeTimer); nativeTimer = null; }
  }
  function startNativePolling() {
    if (nativeTimer || document.hidden) return;
    nativeTimer = setInterval(() => {
      if (!state.native || !nativePlayer || document.hidden) return;
      const dk = state.deck;
      const cur = currentTrack();
      if (!dk.loaded || !cur || !cur.native) return;
      if (windCtx || (dk.status !== 'playing' && dk.status !== 'buffering')) return;
      try {
        const pos = Number(nativePlayer.getPosition()) || 0;
        const dur = Number(nativePlayer.getDuration()) || 0;
        if (dur > 0) dk.duration = dur;
        dk.position = clamp(pos, 0, dk.duration || pos);
      } catch (e) {}
    }, 120);
  }

  // ──────────────────────────── 프레임 루프 ────────────────────────────
  let lastTs = 0;
  let lastCaseLyTick = 0;
  function frame(now) {
    const dt = Math.min(0.05, lastTs ? (now - lastTs) / 1000 : 0.016);
    lastTs = now;
    stepShelf(dt);
    tickDeck(now, dt);
    updateReels(dt);
    vfdStep(now, dt);
    updateVfdTime();
    tickSleep(now);
    updateLyricChip(now);
    if (now - lastCaseLyTick > 220) {
      lastCaseLyTick = now;
      if (!modalEl.hidden) updateCaseLyricsNow();
    }
    requestAnimationFrame(frame);
  }

  function loadDemoTracks() {
    state.userTracks = state.userTracks || [];
    state.demoTracks = DEMO_TRACKS.map(t => Object.assign({ demo: true }, t));
    if (state.native) {
      // 안드로이드: 실제 음원 목록이 도착하기 전까지 데모 7곡을 잠시 보여 준다
      state.baseTracks = state.demoTracks.slice();
      state.tracks = (state.playlists || []).map(p => Object.assign({ kind: 'playlist', artist: p.artist || '믹스테이프', demo: false, user: true, spine: p.spine || '#ece5f6', spineInk: p.spineInk || '#423a66', shelfProgress: 0.3, seed: p.seed || 3.3, art: 'mixtape' }, p)).concat(state.baseTracks);
    } else {
      composeTracks();
    }
    const di = findShelfIdxById('demo-2');
    const sel = di >= 0 ? di : 0;
    SHELF.pos = sel; SHELF.target = sel; SHELF.vel = 0; SHELF.base = -1; SHELF.reflIdx = -1; SHELF.lastPos = -999;
  }

  // 검증용 (테스트 스크립트 전용)
  function selectShelf(idx, immediate) {
    idx = clamp(idx, 0, state.tracks.length - 1);
    SHELF.target = idx;
    if (immediate) {
      SHELF.pos = idx; SHELF.vel = 0; SHELF.dragging = false; SHELF.lastPos = -999;
      updateShelf(true);
      if (state.deck.loaded && state.deck.idx !== idx && state.phase === 'idle') switchDeckTrack(idx);
    }
  }

  // ──────────────────────────── 시작 ────────────────────────────
  function init() {
    applyTheme(getStoredTheme());
    fitStage();
    renderSwatches();
    buildPool();
    initEq();
    bindEvents();
    loadDemoTracks();
    updateShelf(true);
    updateSettingsUI();

    // 시안과 같은 첫 화면: 02 · 한숨 (Breathe) 테이프가 덱에 꽂혀 있고 선반 가운데에 케이스
    const dk = state.deck;
    const di = findShelfIdxById('demo-2');
    const idx0 = di >= 0 ? di : 0;
    dk.loaded = true; dk.idx = idx0; dk.subIdx = 0; dk.status = 'stopped'; dk.position = 0; dk.nativeStarted = null;
    dk.duration = (state.tracks[idx0] && state.tracks[idx0].durationMs) || 0;
    dk.seed = (state.tracks[idx0] && state.tracks[idx0].seed) || 2;
    setDeckContent(idx0, 0);
    bayTape.classList.add('is-in');
    updateButtons();
    updateVfdTime(true);
    requestAnimationFrame(frame);
    setTimeout(() => {
      // 240ms 사이에 안드로이드 음원 목록이 먼저 도착해 덱이 비워졌으면 덮어쓰지 않는다
      if (state.power && state.deck.loaded && state.deck.idx === idx0) showTrackVfd(idx0, { animate: true });
    }, 240);

    // 웹에서 가져온 .tapediary 테이프 복원 (IndexedDB)
    if (!state.native && window.indexedDB) {
      idbGetAllTapes().then(list => {
        if (!list || !list.length) return;
        (async () => {
          let n = 0;
          for (const it of list) {
            try { await importTapeData(it.bundle, { fromStore: true, storeId: it.id, silent: true }); n++; } catch (e) {}
          }
          if (n) {
            const cur = currentItem();
            if (state.deck.loaded && cur && cur.kind === 'playlist' && cur.id === list[0].id) { /* 유지 */ }
            refreshVfd(true);
            updateShelf(true);
          }
        })();
      }).catch(() => {});
    }

    if (state.native) {
      const label = $('#add-pill-txt'); if (label) label.textContent = '테이프 가져오기';
      const sa = $('#set-add'); if (sa) sa.hidden = true;
      const sp = $('#set-perm'); if (sp) sp.hidden = false;
    }
    if (state.native && FEATURES.audio) {
      const banner = $('#native-banner');
      if (banner) { banner.hidden = false; banner.textContent = '폰에 있는 음악을 불러오는 중이에요…'; }
      try { nativePlayer.requestPermission(); } catch (e) {}
      startNativePolling();
      syncFromNative();
    }
  }

  window.__TD__ = {
    state, SHELF, FEATURES, PALETTE, DEMO_TRACKS, VFD, audioEngine, sfx, CASE_STYLES, LABEL_STYLES,
    insertSequence, ejectSequence, performSwap, switchDeckTrack, selectShelf, onCenterTap,
    togglePlay, beginPlay, pausePlayback, stopPlayback, startWind, endWind, skipTrack,
    setDeckContent, openSettings, closeSettings, openCase, closeCase, renderCaseModal, updateShelf, renderEditor,
    setPower, showTrackVfd, showEmptyVfd, fitStage,
    applyNativeTracks, importAudioFiles, buildUserTrack, readAudioTags, parseId3v2, fixMojibakeStr, parseLrc,
    getLyricsInfo, saveLyricsFor, updateLyricsUI: renderCaseLyrics,
    openPlaylistEditor, closePlaylistEditor, renderPlaylistEditor, savePlaylistFromEditor, deletePlaylistById,
    jumpToPlaylistTrack, importTapeData, importTapeFile, exportPlaylistTape, savePlaylistTape, buildTapeBundleFromPlaylist,
    addImportedPlaylist, setSleepTimer, updateSleepUI, syncHiss, applyVolume, updateSettingsUI,
    composeTracks, listOfItem, currentTrack, currentItem, refreshTrackLabel, toast,
    applyTheme, toggleTheme, getStoredTheme
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

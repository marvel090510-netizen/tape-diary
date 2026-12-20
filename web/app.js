/* ═══════════════════════════════════════════════════════════════════
   테이프 다이어리 2차 — 다크 덱 · 선반 목록 · 삽입/꺼내기 애니메이션
   (빌드 도구 없음 · index.html 을 그대로 열어도 동작)

   2차 범위: 화면 연출과 애니메이션만. 실제 음원 재생(MediaStore·ExoPlayer·
   파일 선택기·AnalyserNode VU)은 3차로 미뤘다. 대신 window.NativePlayer /
   window.TapeNative 브리지 계약과 네이티브 모드 진입 코드는 그대로 남겨 두어
   다음 차에 FEATURES.audio = true 로 다시 켤 수 있게 했다.
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  // 2차: 재생 기능 꺼 둠 (3차에서 재개)
  const FEATURES = { audio: false };

  // ──────────────────────────── 작은 도우미 ────────────────────────────
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const pad2 = n => String(n).padStart(2, '0');
  const fmtTime = ms => {
    ms = Math.max(0, Number(ms) || 0);
    const t = Math.floor(ms / 1000);
    return Math.floor(t / 60) + ':' + pad2(t % 60);
  };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const vib = ms => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} };
  const finished = a => new Promise(res => {
    let done = false;
    const f = () => { if (done) return; done = true; res(); };
    try { if (a && a.finished && a.finished.then) a.finished.then(f, f); } catch (e) { f(); }
    setTimeout(f, 1600);
  });

  // ──────────────────────────── 라벨 색 팔레트 (8색 · 저장 키 유지) ────────────────────────────
  const PALETTE = {
    cream:    { name: '크림',     band: '#cfc7b2', bandDark: '#a39b84', spine: '#b5ae9a', spineInk: '#2c2923', paper: '#f2ecdf' },
    coral:    { name: '코랄',     band: '#cf2a1e', bandDark: '#9e1a12', spine: '#8f3a30', spineInk: '#f3ead9', paper: '#f2ecdf' },
    mustard:  { name: '머스터드', band: '#d19a1e', bandDark: '#a27412', spine: '#a8842c', spineInk: '#f6eeda', paper: '#f2ecdf' },
    teal:     { name: '틸',       band: '#1d8b82', bandDark: '#12635c', spine: '#2f6b64', spineInk: '#eef2ee', paper: '#f2ecdf' },
    lavender: { name: '라벤더',   band: '#8a7bb0', bandDark: '#665a8c', spine: '#7a6f99', spineInk: '#f2eef8', paper: '#f2ecdf' },
    mint:     { name: '민트',     band: '#6fa87e', bandDark: '#4c7e5b', spine: '#5d8768', spineInk: '#eef5ee', paper: '#f2ecdf' },
    sky:      { name: '스카이',   band: '#5a8cba', bandDark: '#3e6a92', spine: '#4d7193', spineInk: '#eef3f8', paper: '#f2ecdf' },
    wine:     { name: '와인',     band: '#7e2f3c', bandDark: '#5a1e28', spine: '#6e2e38', spineInk: '#f4e6e8', paper: '#f2ecdf' }
  };
  const PALETTE_KEYS = Object.keys(PALETTE);

  // ──────────────────────────── 데모 테이프 6개 (무음) ────────────────────────────
  const DEMO_TRACKS = [
    { id: 'demo-1', title: '여름밤 라디오',   artist: '아날로그 스테레오', durationMs: 222000, color: 'coral',    shelfProgress: 0.22, seed: 1.3 },
    { id: 'demo-2', title: '골목길 오후',     artist: '테이프 다이어리',   durationMs: 178000, color: 'mustard',  shelfProgress: 0.42, seed: 2.7 },
    { id: 'demo-3', title: '별빛 드라이브',   artist: '88.7 FM',           durationMs: 256000, color: 'teal',     shelfProgress: 0.15, seed: 4.1 },
    { id: 'demo-4', title: '창문가의 노래',   artist: '느린 오후',         durationMs: 185000, color: 'lavender', shelfProgress: 0.58, seed: 5.6 },
    { id: 'demo-5', title: '비 오는 날의 재즈', artist: '빗소리 클럽',     durationMs: 268000, color: 'sky',      shelfProgress: 0.32, seed: 7.2 },
    { id: 'demo-6', title: '첫눈 오는 날',    artist: '겨울 산책',         durationMs: 201000, color: 'mint',     shelfProgress: 0.70, seed: 8.9 }
  ];

  // ──────────────────────────── 저장소 (라벨 · 키 고정) ────────────────────────────
  const LS_KEY = 'tapeDiary.labels.v1';
  let labelStore = {};
  try { labelStore = JSON.parse(localStorage.getItem(LS_KEY) || '{}') || {}; } catch (e) { labelStore = {}; }
  function saveLabels() { try { localStorage.setItem(LS_KEY, JSON.stringify(labelStore)); } catch (e) {} }
  function labelOf(track) {
    const o = labelStore[track.id] || {};
    const title = (typeof o.title === 'string' && o.title.trim()) ? o.title.trim() : track.title;
    const color = (o.color && PALETTE[o.color]) ? o.color : (track.color || 'coral');
    return { title, color };
  }
  function paletteOf(track) { return PALETTE[labelOf(track).color] || PALETTE.coral; }

  // ──────────────────────────── 상태 ────────────────────────────
  const state = {
    tracks: [],
    phase: 'shelf',            // shelf | inserting | player | ejecting
    currentIdx: 0,
    status: 'stopped',         // stopped | playing | paused | ff | rw | ended
    position: 0,
    duration: 0,
    angleL: 0,
    angleR: 0,
    seed: 1.7,
    native: false,
    nativeLevel: null,
    modalTrackId: null,
    bayEls: null
  };

  // ──────────────────────────── 네이티브 브리지 (계약 유지 · 2차에는 호출하지 않음) ────────────────────────────
  const nativePlayer = (typeof window.NativePlayer !== 'undefined' && window.NativePlayer) ? window.NativePlayer : null;
  state.native = !!nativePlayer;
  let nativeLoadedId = null;

  window.TapeNative = {
    onTracks(json) {
      try { applyNativeTracks(JSON.parse(json)); } catch (e) { console.warn('tracks parse', e); }
    },
    onState(json) {
      try { onNativeState(JSON.parse(json)); } catch (e) {}
    },
    onLevel(l, r) {
      state.nativeLevel = { l: clamp(Number(l) || 0, 0, 1), r: clamp(Number(r) || 0, 0, 1), t: performance.now() };
    },
    onError(msg) {
      toast('재생 오류: ' + msg);
    }
  };

  // ──────────────────────────── Web Audio 합성 효과음 ────────────────────────────
  const sfx = (function () {
    let ctx = null, master = null, motor = null, wind = null;

    function ensure() {
      if (ctx) return ctx;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        master = ctx.createGain();
        master.gain.value = 0.85;
        master.connect(ctx.destination);
      } catch (e) { ctx = null; master = null; }
      return ctx;
    }
    function unlock() {
      const c = ensure();
      if (c && c.state === 'suspended') { c.resume().catch(() => {}); }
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
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(205, t);
        o.frequency.exponentialRampToValueAtTime(72, t + 0.038);
        env(g, t, 0.002, 0.22 * s, 0.05);
        o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.1);
        const n = c.createBufferSource(); n.buffer = noiseBuf(c, 0.03);
        const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2300; f.Q.value = 1.1;
        const ng = c.createGain(); env(ng, t, 0.001, 0.12 * s, 0.026);
        n.connect(f); f.connect(ng); ng.connect(master); n.start(t);
      } catch (e) {}
    }

    function clunk() {
      const c = ensure(); if (!c) return;
      const t = c.currentTime;
      try {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(125, t);
        o.frequency.exponentialRampToValueAtTime(46, t + 0.12);
        env(g, t, 0.004, 0.5, 0.17);
        o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.24);
        click(1.15);
        const n = c.createBufferSource(); n.buffer = noiseBuf(c, 0.07);
        const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 880; f.Q.value = 0.8;
        const ng = c.createGain(); env(ng, t + 0.045, 0.003, 0.2, 0.06);
        n.connect(f); f.connect(ng); ng.connect(master); n.start(t + 0.045);
      } catch (e) {}
    }

    function eject() {
      clunk();
      const c = ensure(); if (!c) return;
      try {
        const t = c.currentTime + 0.13;
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(235, t);
        o.frequency.exponentialRampToValueAtTime(430, t + 0.13);
        env(g, t, 0.004, 0.13, 0.15);
        o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.3);
      } catch (e) {}
    }

    // 문 열림: 걸쇠 딸깍 + 유리/경첩이 아래로 미끄러지는 소리 + 끝에 툭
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

    // 문 닫힘: 공기 스윽 + 철컥(낮은 통 + 딸깍) + 걸쇠가 두 번 튕기는 소리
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

    // INDEX 종이 카드가 올라오는 소리
    function paperSlide() {
      const c = ensure(); if (!c) return;
      try {
        const t = c.currentTime;
        const n = c.createBufferSource(); n.buffer = noiseBuf(c, 0.42);
        const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 0.9;
        f.frequency.setValueAtTime(700, t);
        f.frequency.exponentialRampToValueAtTime(2300, t + 0.22);
        f.frequency.exponentialRampToValueAtTime(1100, t + 0.38);
        const g = c.createGain(); env(g, t, 0.05, 0.075, 0.32);
        n.connect(f); f.connect(g); g.connect(master); n.start(t);
      } catch (e) {}
    }

    function setMotor(on) {
      const c = ensure(); if (!c) return;
      if (on && !motor) {
        try {
          const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 57;
          const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 230;
          const g = c.createGain();
          const t = c.currentTime;
          g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.018, t + 0.18);
          o.connect(f); f.connect(g); g.connect(master); o.start();
          const lfo = c.createOscillator(); lfo.frequency.value = 6.2;
          const lg = c.createGain(); lg.gain.value = 1.5;
          lfo.connect(lg); lg.connect(o.frequency); lfo.start();
          const hiss = c.createBufferSource(); hiss.buffer = noiseBuf(c, 0.6); hiss.loop = true;
          const hf = c.createBiquadFilter(); hf.type = 'highpass'; hf.frequency.value = 5200;
          const hg = c.createGain();
          hg.gain.setValueAtTime(0.0001, t); hg.gain.exponentialRampToValueAtTime(0.007, t + 0.22);
          hiss.connect(hf); hf.connect(hg); hg.connect(master); hiss.start();
          motor = { o, g, lfo, lg, hiss, hg };
        } catch (e) {}
      } else if (!on && motor) {
        const m = motor; motor = null;
        try {
          const t = c.currentTime;
          m.g.gain.cancelScheduledValues(t); m.g.gain.setValueAtTime(Math.max(0.0001, m.g.gain.value), t);
          m.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
          m.hg.gain.cancelScheduledValues(t); m.hg.gain.setValueAtTime(Math.max(0.0001, m.hg.gain.value), t);
          m.hg.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        } catch (e) {}
        setTimeout(() => { try { m.o.stop(); m.lfo.stop(); m.hiss.stop(); } catch (e) {} }, 280);
      }
    }

    function windStart(dir) {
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
        const hg = c.createGain();
        hg.gain.setValueAtTime(0.0001, t); hg.gain.exponentialRampToValueAtTime(0.022, t + 0.1);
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
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(68, t + 0.06);
        env(g, t, 0.002, 0.18, 0.07);
        o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.13);
      } catch (e) {}
    }

    return {
      unlock, click, clunk, eject, doorOpen, doorClose, paperSlide,
      setMotor, windStart, windStop, caseOpen, caseClose,
      get ctx() { return ensure(); }
    };
  })();

  // ──────────────────────────── 카세트 커버 아트 (SVG) ────────────────────────────
  const HUB_L = 124, HUB_R = 226, HUB_Y = 101;
  const PACK_R0 = 24, PACK_RM = 46;
  function packR(progress, isLeft) {
    const p = clamp(progress, 0, 1);
    const frac = isLeft ? (1 - p) : p;
    return Math.sqrt(PACK_R0 * PACK_R0 + frac * (PACK_RM * PACK_RM - PACK_R0 * PACK_R0));
  }
  function hubSVG(cx, cy, cls) {
    let teeth = '';
    for (let i = 0; i < 6; i++) {
      teeth += `<rect x="${cx - 2.7}" y="${cy - 17.5}" width="5.4" height="11" rx="1.5" fill="#efe9d8" stroke="#8c8574" stroke-width=".5" transform="rotate(${i * 60} ${cx} ${cy})"/>`;
    }
    return `<g class="reel ${cls}" style="transform-origin:${cx}px ${cy}px">
      <circle cx="${cx}" cy="${cy}" r="12.5" fill="url(#gHub)" stroke="#8c8574" stroke-width="1"/>
      ${teeth}
      <circle cx="${cx}" cy="${cy}" r="12.5" fill="url(#gHub)"/>
      <circle cx="${cx}" cy="${cy}" r="5.8" fill="#0c0d0f"/>
      <circle cx="${cx}" cy="${cy}" r="5.8" fill="none" stroke="#6f695c" stroke-width=".9"/>
    </g>`;
  }
  function coverSVG(track, opts) {
    opts = opts || {};
    const lab = labelOf(track);
    const pal = PALETTE[lab.color] || PALETTE.coral;
    const p = clamp(opts.progress == null ? 0.18 : opts.progress, 0, 1);
    const rL = packR(p, true).toFixed(1), rR = packR(p, false).toFixed(1);
    const title = esc(lab.title);
    return `<svg class="cover-svg" viewBox="0 0 350 500" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="--band:${pal.band};--band-d:${pal.bandDark};--paper:${pal.paper};--ink:${pal.ink || '#161616'}">
      <rect x="0" y="0" width="350" height="500" rx="13" fill="#1b1d1f"/>
      <rect x="7" y="7" width="336" height="486" rx="6" fill="var(--paper)"/>
      <!-- INDEX 열 -->
      <rect x="292" y="7" width="51" height="486" fill="#ede6d6"/>
      <line x1="292" y1="7" x2="292" y2="493" stroke="rgba(30,22,14,.45)" stroke-width="1"/>
      <line x1="292" y1="33" x2="343" y2="33" stroke="rgba(30,22,14,.35)" stroke-width="1"/>
      <line x1="306" y1="36" x2="306" y2="488" stroke="rgba(30,22,14,.10)" stroke-width=".8"/>
      <line x1="322" y1="36" x2="322" y2="488" stroke="rgba(30,22,14,.10)" stroke-width=".8"/>
      <line x1="338" y1="36" x2="338" y2="488" stroke="rgba(30,22,14,.10)" stroke-width=".8"/>
      <text x="297" y="24" class="cvr-idx">INDEX</text>
      <text x="316" y="42" class="cvr-script" style="writing-mode:vertical-rl">${title}</text>
      <!-- 윗면 색 띠 -->
      <rect x="7" y="7" width="285" height="196" fill="var(--band)"/>
      <rect x="7" y="7" width="285" height="196" fill="url(#gBandShade)"/>
      <text x="20" y="122" class="cvr-A">A</text>
      <text x="64" y="44" class="cvr-chrome" style="writing-mode:vertical-rl">PocketCass</text>
      <text x="280" y="42" class="cvr-nr" style="writing-mode:vertical-rl">NOISE REDUCTION</text>
      <rect x="263" y="150" width="13" height="12" rx="1" fill="#f2eee2"/>
      <rect x="277" y="150" width="13" height="12" rx="1" fill="#141414"/>
      <text x="269.5" y="158.8" text-anchor="middle" font-size="5.6" font-weight="800" fill="#141414" style="font-family:inherit">ON</text>
      <text x="283.5" y="158.8" text-anchor="middle" font-size="5.4" font-weight="800" fill="#e8e4da" style="font-family:inherit">OFF</text>
      <!-- 창 -->
      <rect x="86" y="30" width="178" height="142" rx="13" fill="#0b0c0d"/>
      <rect x="86" y="30" width="178" height="142" rx="13" fill="url(#gWin)"/>
      <rect x="86" y="30" width="178" height="142" rx="13" fill="none" stroke="rgba(255,255,255,.14)" stroke-width="1.2"/>
      <circle class="pack pack-l" cx="${HUB_L}" cy="${HUB_Y}" r="${rL}" fill="url(#gPack)"/>
      <circle class="pack pack-r" cx="${HUB_R}" cy="${HUB_Y}" r="${rR}" fill="url(#gPack)"/>
      <circle class="pack pack-l" cx="${HUB_L}" cy="${HUB_Y}" r="${rL}" fill="none" stroke="rgba(255,255,255,.10)" stroke-width="1"/>
      <circle class="pack pack-r" cx="${HUB_R}" cy="${HUB_Y}" r="${rR}" fill="none" stroke="rgba(255,255,255,.10)" stroke-width="1"/>
      <line x1="148" y1="${HUB_Y}" x2="202" y2="${HUB_Y}" stroke="rgba(255,255,255,.42)" stroke-width="1"/>
      <g stroke="rgba(255,255,255,.34)" stroke-width=".9">
        <line x1="156" y1="96" x2="156" y2="106"/><line x1="162" y1="94" x2="162" y2="108"/>
        <line x1="169" y1="96" x2="169" y2="106"/><line x1="175" y1="92" x2="175" y2="110"/>
        <line x1="181" y1="96" x2="181" y2="106"/><line x1="188" y1="94" x2="188" y2="108"/>
        <line x1="194" y1="96" x2="194" y2="106"/>
      </g>
      ${hubSVG(HUB_L, HUB_Y, 'reel-l')}${hubSVG(HUB_R, HUB_Y, 'reel-r')}
      <path d="M96 34 h30 l-34 134 h-6 z" fill="#fff" opacity=".07"/>
      <path d="M240 34 h14 v14 l-22 124 h-8 z" fill="#fff" opacity=".045"/>
      <!-- 아랫면 크림 띠 -->
      <rect x="7" y="203" width="285" height="205" fill="var(--paper)"/>
      <line x1="7" y1="203" x2="292" y2="203" stroke="rgba(0,0,0,.25)" stroke-width="1"/>
      <text x="24" y="268" class="cvr-word">PocketCass</text>
      <text x="24" y="284" class="cvr-type">TYPE I (NORMAL) POSITION</text>
      <polygon points="140,230 162,230 162,220 186,241 162,262 162,252 140,252" fill="var(--band)"/>
      <text x="232" y="247" class="cvr-compact">Compact</text>
      <text x="232" y="254.5" class="cvr-compact">CASSETTE</text>
      <text x="226" y="278" class="cvr-chf" fill="var(--band)">CHF60</text>
      <line x1="24" y1="300" x2="276" y2="300" stroke="rgba(30,22,14,.16)" stroke-width="1"/>
      <!-- 아래 검은 셸 -->
      <rect x="7" y="352" width="285" height="141" fill="#15120f"/>
      <rect x="7" y="352" width="285" height="141" fill="url(#gShell)"/>
      <line x1="7" y1="352" x2="292" y2="352" stroke="rgba(0,0,0,.55)" stroke-width="1.4"/>
      <line x1="7" y1="353.4" x2="292" y2="353.4" stroke="rgba(255,255,255,.10)" stroke-width="1"/>
      <circle cx="42" cy="418" r="6" fill="#050505" stroke="#2e2a24" stroke-width="1.2"/>
      <circle cx="252" cy="418" r="6" fill="#050505" stroke="#2e2a24" stroke-width="1.2"/>
      <rect x="86" y="410" width="16" height="10" rx="2" fill="#070707"/>
      <rect x="118" y="410" width="16" height="10" rx="2" fill="#070707"/>
      <rect x="164" y="410" width="16" height="10" rx="2" fill="#070707"/>
      <rect x="196" y="410" width="16" height="10" rx="2" fill="#070707"/>
      <rect x="142" y="428" width="52" height="30" rx="3" fill="#090909" stroke="#2c2823" stroke-width="1"/>
      <rect x="154" y="436" width="28" height="13" rx="1.5" fill="#1f1c18"/>
      <g fill="#080808"><circle cx="40" cy="466" r="3"/><circle cx="58" cy="466" r="3"/><circle cx="236" cy="466" r="3"/><circle cx="254" cy="466" r="3"/></g>
      <rect x="112" y="462" width="46" height="6" rx="2" fill="#0a0a0a"/><rect x="176" y="462" width="46" height="6" rx="2" fill="#0a0a0a"/>
      <!-- 케이스 유리 가장자리 -->
      <path d="M2 62 L62 2 L98 2 L2 102 Z" fill="#fff" opacity=".055"/>
      <path d="M348 40 L348 86 L262 0 L300 0 Z" fill="#fff" opacity=".04"/>
      <rect x="0.75" y="0.75" width="348.5" height="498.5" rx="12.5" fill="none" stroke="rgba(255,255,255,.11)" stroke-width="1.5"/>
    </svg>`;
  }
  function paintCover(svg, lab, pal) {
    if (!svg) return;
    svg.style.setProperty('--band', pal.band);
    svg.style.setProperty('--band-d', pal.bandDark);
    svg.style.setProperty('--paper', pal.paper);
    const sc = svg.querySelector('.cvr-script'); if (sc) sc.textContent = lab.title;
  }
  function spineHTML(idx, lab) {
    return `<div class="spine"><span class="spine-no">${pad2(idx + 1)}</span><span class="spine-sep">|</span><span class="spine-title">${esc(lab.title)}</span><span class="spine-artist"> · 알 수 없는 아티스트</span></div>`;
  }

  // ──────────────────────────── DOM 참조 ────────────────────────────
  const app = $('#app');
  const shelfEl = $('#shelf');
  const playerEl = $('#player');
  const stageEl = $('#shelf-stage');
  const railEl = $('#shelf-rail');
  const reflEl = $('#shelf-refl');
  const reflArtEl = $('#shelf-refl-art');
  const bayEl = $('#bay');
  const bayZoom = $('.bay-zoom');
  const bayTape = $('#bay-tape');
  const bayIndex = $('#bay-index');
  const idxTitleEl = $('#idx-title');
  const door = $('#door');
  const bayLed = $('#bay-led');
  const flyEl = $('#fly');
  const btnPlay = $('#btn-play');
  const btnStop = $('#btn-stop');
  const btnRew = $('#btn-rew');
  const btnFf = $('#btn-ff');
  const btnEject = $('#btn-eject');
  const seekEl = $('#seek');
  const seekFillEl = $('#seek-fill');
  const seekKnobEl = $('#seek-knob');
  const timeCurEl = $('#time-cur');
  const timeDurEl = $('#time-dur');
  const pTimeEl = $('#p-time');
  const modalEl = $('#modal');
  const jewelEl = $('#jewel');
  const labelInputEl = $('#label-input');
  const toastEl = $('#toast');

  // ──────────────────────────── VU 미터 (두 바늘) ────────────────────────────
  const vuEls = { L: null, R: null };
  function buildMeters() {
    ['L', 'R'].forEach(ch => {
      const host = $('#vu-' + ch.toLowerCase()); if (!host) return;
      const cx = 85, cy = 90, r = 68;
      const angOf = v => -48 + v * 96;
      const pt = (deg, rr) => { const a = deg * Math.PI / 180; return [cx + Math.sin(a) * rr, cy - Math.cos(a) * rr]; };
      const arc = (v0, v1, rr) => { const a = pt(angOf(v0), rr), b = pt(angOf(v1), rr); return `M ${a[0].toFixed(1)} ${a[1].toFixed(1)} A ${rr} ${rr} 0 0 1 ${b[0].toFixed(1)} ${b[1].toFixed(1)}`; };
      let s = `<svg class="vu-svg" viewBox="0 0 170 96" aria-hidden="true">`;
      s += `<rect x="1" y="1" width="168" height="94" rx="5" fill="url(#gVuFace)"/>`;
      s += `<path d="${arc(0, 1, r)}" fill="none" stroke="#3a2a17" stroke-width="1.4" opacity=".85"/>`;
      s += `<path d="${arc(.8, 1, r)}" fill="none" stroke="#b6301a" stroke-width="3" stroke-linecap="round"/>`;
      for (let i = 0; i <= 16; i++) {
        const v = i / 16, major = i % 4 === 0;
        const a = pt(angOf(v), major ? 60 : 64), b = pt(angOf(v), r);
        const col = v >= 0.8 ? '#a52c14' : '#33240f';
        s += `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="${col}" stroke-width="${major ? 1.9 : 1}" stroke-linecap="round"/>`;
      }
      const labels = [[0.02, '-20'], [.24, '-10'], [.44, '-5'], [.64, '0'], [.90, '+3']];
      labels.forEach(([v, txt]) => {
        const a = pt(angOf(v), 47), col = v >= 0.8 ? '#a52c14' : '#33240f';
        s += `<text x="${a[0].toFixed(1)}" y="${(a[1] + 3.2).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="800" fill="${col}" style="font-family:inherit">${txt}</text>`;
      });
      s += `<text x="12" y="84" font-size="11" font-weight="900" letter-spacing="1" fill="#33240f" style="font-family:inherit">VU</text>`;
      s += `<text x="152" y="18" font-size="10.5" font-weight="900" fill="#33240f" style="font-family:inherit">${ch}</text>`;
      s += `<g class="vu-needle" transform="rotate(-48 ${cx} ${cy})"><line x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy - 62}" stroke="#1b1410" stroke-width="1.9" stroke-linecap="round"/></g>`;
      s += `<circle cx="${cx}" cy="${cy}" r="5" fill="#2a211a" stroke="#0e0b08" stroke-width="1"/>`;
      s += `<path d="M8 4 H162 L150 24 H20 Z" fill="#fff" opacity=".07"/>`;
      s += `</svg>`;
      host.innerHTML = s;
      vuEls[ch] = host.querySelector('.vu-needle');
    });
  }

  // ──────────────────────────── 라벨 색 견본 ────────────────────────────
  function renderSwatches() {
    const wrap = $('#swatches'); if (!wrap) return;
    wrap.innerHTML = PALETTE_KEYS.map(k => {
      const p = PALETTE[k];
      return `<button class="swatch" type="button" data-color="${k}" aria-label="${esc(p.name)}" title="${esc(p.name)}" style="background:linear-gradient(135deg, ${p.band} 0%, ${p.bandDark} 100%)"></button>`;
    }).join('');
  }

  // ──────────────────────────── 선반 (커버플로우 3D) ────────────────────────────
  const SHELF = {
    pos: 0, target: 0,
    pool: [], span: 3,
    C: 218, H: 311, D: 28, cx: 0, baselineY: 0, stageW: 0, stageH: 0,
    lift: 0, liftActive: false,
    dragging: false,
    lastPos: -999, base: -1, reflIdx: -1
  };

  function readShelfMetrics() {
    if (!stageEl) return;
    const W = stageEl.clientWidth, H = stageEl.clientHeight;
    if (!W || !H) return;
    SHELF.stageW = W; SHELF.stageH = H;
    const C = Math.round(clamp(W * 0.54, 160, 230));
    const CH = Math.round(C / 0.70);
    const D = Math.round(C * 0.125);
    SHELF.C = C; SHELF.H = CH; SHELF.D = D;
    SHELF.cx = W / 2;
    SHELF.baselineY = Math.round(H * 0.76);
    railEl.style.setProperty('--cw', C + 'px');
    railEl.style.setProperty('--ch', CH + 'px');
    railEl.style.setProperty('--cd', D + 'px');
    // 유광 바닥 반사
    const k = 900 / (900 - 90);
    const rw = C * k, rh = CH * k;
    reflEl.style.left = (SHELF.cx - rw / 2) + 'px';
    reflEl.style.top = SHELF.baselineY + 'px';
    reflEl.style.width = rw + 'px';
    reflEl.style.height = Math.round(rh * 0.46) + 'px';
    reflArtEl.style.height = Math.round(rh) + 'px';
    reflArtEl.style.marginTop = (-Math.round(rh)) + 'px';
    $('#shelf-floor').style.top = SHELF.baselineY + 'px';
    SHELF.lastPos = -999;
  }

  function buildPool() {
    railEl.innerHTML = ''; SHELF.pool = [];
    for (let k = -SHELF.span; k <= SHELF.span; k++) {
      const el = document.createElement('div');
      el.className = 'case';
      el.innerHTML = '<div class="case-face"></div><div class="case-spine case-spine--l"></div><div class="case-spine case-spine--r"></div><div class="case-shade"></div>';
      railEl.appendChild(el);
      SHELF.pool.push({
        k, el, idx: null,
        face: el.querySelector('.case-face'),
        spineL: el.querySelector('.case-spine--l'),
        spineR: el.querySelector('.case-spine--r'),
        shade: el.querySelector('.case-shade'),
        dim: -1
      });
    }
  }

  function bindSlot(slot, idx) {
    const t = state.tracks[idx]; if (!t) return;
    slot.idx = idx;
    const lab = labelOf(t), pal = PALETTE[lab.color] || PALETTE.coral;
    slot.face.innerHTML = coverSVG(t, { progress: t.shelfProgress == null ? 0.2 : t.shelfProgress });
    const sp = spineHTML(idx, lab);
    slot.spineL.innerHTML = sp; slot.spineR.innerHTML = sp;
    slot.el.style.setProperty('--spine', pal.spine);
    slot.el.style.setProperty('--spine-ink', pal.spineInk);
    slot.el.dataset.idx = String(idx);
  }

  function updateShelf(force) {
    if (!force && Math.abs(SHELF.pos - SHELF.lastPos) < 0.0006 && Math.abs(SHELF.lift - (SHELF.lastLift || 0)) < 0.05) return;
    SHELF.lastPos = SHELF.pos; SHELF.lastLift = SHELF.lift;
    const n = state.tracks.length; if (!n) return;
    const base = Math.round(SHELF.pos);
    const { C, H, cx, baselineY } = SHELF;
    const step1 = C * 0.55, stepN = C * 0.40;
    for (const slot of SHELF.pool) {
      const i = base + slot.k;
      if (i < 0 || i >= n) { slot.el.style.display = 'none'; continue; }
      slot.el.style.display = '';
      if (slot.idx !== i) bindSlot(slot, i);
      const d = i - SHELF.pos;
      const ad = Math.abs(d), sgn = d < 0 ? -1 : 1;
      if (ad > 2.35) { slot.el.style.visibility = 'hidden'; continue; }
      if (slot.el.style.visibility === 'hidden') slot.el.style.visibility = '';
      const ax = ad <= 1 ? ad * step1 : step1 + (ad - 1) * stepN * (1 - 0.10 * (ad - 1));
      const x = sgn * ax;
      let rot = d * 44;
      if (ad > 1) rot += sgn * Math.min(1.2, ad - 1) * 12;
      const s = ad <= 0.02 ? 1 : Math.max(0.60, 1 - 0.10 * ad);
      let z = ad <= 0.02 ? 90 : (-30 - 44 * Math.min(ad, 2.4));
      let y = 0, tilt = 0, sc = s;
      if (ad < 0.5) {
        const kk = 1 - ad * 2;
        y -= SHELF.lift * kk;
        z += SHELF.lift * 0.32 * kk;
        tilt = -SHELF.lift * 0.016 * kk;
        sc = s * (1 + SHELF.lift * 0.0005 * kk);
      }
      slot.el.style.transform = `translate3d(${(cx - C / 2 + x).toFixed(2)}px, ${(baselineY - H + y).toFixed(2)}px, ${z.toFixed(2)}px) rotateY(${rot.toFixed(2)}deg) rotate(${tilt.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
      const dim = clamp((ad - 0.25) * 0.34, 0, 0.55);
      if (slot.dim !== dim) { slot.dim = dim; slot.shade.style.setProperty('--dim', dim.toFixed(3)); }
    }
    const ci = clamp(base, 0, n - 1);
    if (ci !== SHELF.base || force) { SHELF.base = ci; updateShelfUI(); }
    const frac = Math.abs(SHELF.pos - Math.round(SHELF.pos));
    reflEl.style.opacity = String(clamp(0.40 * (1 - frac * 1.1) * (1 - Math.min(1, SHELF.lift / 150)), 0.03, 0.40));
  }

  function updateShelfUI() {
    const n = state.tracks.length; if (!n) return;
    const ci = clamp(Math.round(SHELF.pos), 0, n - 1);
    const t = state.tracks[ci]; if (!t) return;
    const lab = labelOf(t);
    $('#shelf-title').textContent = lab.title;
    $('#shelf-artist').textContent = '알 수 없는 아티스트';
    $('#pager-num').textContent = pad2(ci + 1) + ' / ' + pad2(n);
    const dots = $('#pager-dots');
    if (dots.childElementCount !== n) {
      dots.innerHTML = state.tracks.map(() => '<i></i>').join('');
    }
    Array.from(dots.children).forEach((el, i) => el.classList.toggle('on', i === ci));
    if (SHELF.reflIdx !== ci) {
      SHELF.reflIdx = ci;
      reflArtEl.innerHTML = coverSVG(t, { progress: t.shelfProgress == null ? 0.2 : t.shelfProgress });
    }
  }

  function stepShelf(dt) {
    const n = state.tracks.length; if (!n) return;
    if (!SHELF.dragging) {
      const diff = SHELF.target - SHELF.pos;
      if (Math.abs(diff) > 0.0004) {
        SHELF.pos += diff * (1 - Math.exp(-dt * 13));
        if (Math.abs(SHELF.target - SHELF.pos) <= 0.0004) SHELF.pos = SHELF.target;
      } else SHELF.pos = SHELF.target;
    }
    if (!SHELF.liftActive && SHELF.lift !== 0) {
      SHELF.lift += (0 - SHELF.lift) * (1 - Math.exp(-dt * 16));
      if (Math.abs(SHELF.lift) < 0.4) SHELF.lift = 0;
    }
    updateShelf();
  }

  // ──────────────────────────── 선반 제스처 (가로 스크롤 · 위로 밀기) ────────────────────────────
  let shDrag = null;
  function onStageDown(e) {
    if (state.phase !== 'shelf') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const caseEl = e.target.closest ? e.target.closest('.case') : null;
    shDrag = {
      pid: e.pointerId, x0: e.clientX, y0: e.clientY, lx: e.clientX, ly: e.clientY, lt: performance.now(),
      mode: null, pos0: SHELF.pos, velPx: 0, velPy: 0, lift0: SHELF.lift,
      idx: caseEl ? Number(caseEl.dataset.idx) : null
    };
  }
  function onStageMove(e) {
    if (!shDrag || e.pointerId !== shDrag.pid) return false;
    const d = shDrag;
    const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    if (!d.mode) {
      if (Math.abs(dx) > 8 && Math.abs(dx) >= Math.abs(dy)) {
        d.mode = 'scroll'; SHELF.dragging = true; SHELF.liftActive = false;
        try { stageEl.setPointerCapture(e.pointerId); } catch (err) {}
      } else if (dy < -8 && Math.abs(dy) > Math.abs(dx) * 1.12) {
        const center = clamp(Math.round(SHELF.pos), 0, state.tracks.length - 1);
        if (d.idx === center) {
          d.mode = 'lift'; SHELF.liftActive = true;
          try { stageEl.setPointerCapture(e.pointerId); } catch (err) {}
          sfx.unlock(); sfx.click(0.35); vib(8);
        } else {
          shDrag = null; return false;
        }
      } else return false;
    }
    if (e.cancelable) e.preventDefault();
    const now = performance.now();
    const dt = Math.max(1, now - d.lt);
    if (d.mode === 'scroll') {
      const unit = SHELF.C * 0.62;
      const maxI = state.tracks.length - 1;
      let np = d.pos0 - dx / unit;
      if (np < 0) np = np * 0.25;
      if (np > maxI) np = maxI + (np - maxI) * 0.25;
      SHELF.pos = np; SHELF.target = np;
      d.velPx = d.velPx * 0.6 + ((e.clientX - d.lx) / dt) * 0.4;
    } else if (d.mode === 'lift') {
      SHELF.lift = clamp(d.lift0 - dy, 0, 460);
      d.velPy = d.velPy * 0.55 + ((e.clientY - d.ly) / dt) * 0.45;
    }
    d.lx = e.clientX; d.ly = e.clientY; d.lt = now;
    return true;
  }
  function onStageUp(e) {
    if (!shDrag || e.pointerId !== shDrag.pid) return;
    const d = shDrag; shDrag = null;
    const maxI = Math.max(0, state.tracks.length - 1);
    if (d.mode === 'scroll') {
      SHELF.dragging = false;
      const unit = SHELF.C * 0.62;
      const vIdx = -d.velPx / unit;
      let tgt;
      if (Math.abs(e.clientX - d.x0) < 7 && d.idx != null) {
        tgt = d.idx;   // 이웃 케이스를 톡 누르면 그 쪽으로
      } else {
        tgt = Math.round(SHELF.pos + clamp(vIdx * 0.20, -2.5, 2.5));
      }
      tgt = clamp(tgt, 0, maxI);
      if (tgt !== Math.round(SHELF.pos)) { sfx.unlock(); sfx.click(0.28); }
      SHELF.target = tgt;
    } else if (d.mode === 'lift') {
      SHELF.liftActive = false;
      const trig = Math.min(120, SHELF.stageH * 0.17);
      if (SHELF.lift > trig || (d.velPy < -520 && SHELF.lift > 26)) {
        insertSequence(clamp(Math.round(SHELF.pos), 0, maxI));
      }
    }
  }

  // ──────────────────────────── 덱 베이 · 문 · INDEX ────────────────────────────
  function layoutDeck() {
    const W = bayEl.clientWidth, H = bayEl.clientHeight;
    if (!W || !H) return;
    const th = Math.round(H * 0.72);
    const tw = Math.round(th * 0.70);
    bayEl.style.setProperty('--tape-w', tw + 'px');
    bayEl.style.setProperty('--tape-h', th + 'px');
  }

  let doorAnim = null, idxAnim = null;
  function openDoor() {
    try { if (doorAnim) doorAnim.cancel(); } catch (e) {}
    doorAnim = door.animate([
      { transform: 'rotateX(0deg)', opacity: 1, offset: 0, easing: 'cubic-bezier(.5,.02,.4,1)' },
      { transform: 'rotateX(-9deg)', opacity: 1, offset: .14 },
      { transform: 'rotateX(-78deg)', opacity: 1, offset: .80 },
      { transform: 'rotateX(-84deg)', opacity: 0, offset: 1 }
    ], { duration: 460, fill: 'forwards' });
    return finished(doorAnim);
  }
  function closeDoor() {
    try { if (doorAnim) doorAnim.cancel(); } catch (e) {}
    doorAnim = door.animate([
      { transform: 'rotateX(-84deg)', opacity: 0, offset: 0, easing: 'cubic-bezier(.45,.02,.55,.75)' },
      { transform: 'rotateX(-24deg)', opacity: 1, offset: .22, easing: 'linear' },
      { transform: 'rotateX(3.4deg)', opacity: 1, offset: .66, easing: 'ease-out' },
      { transform: 'rotateX(-1.2deg)', offset: .82, easing: 'ease-in-out' },
      { transform: 'rotateX(.45deg)', offset: .92, easing: 'ease-in-out' },
      { transform: 'rotateX(0deg)', offset: 1 }
    ], { duration: 560, fill: 'forwards' });
    return finished(doorAnim);
  }
  function riseIndex(show) {
    try { if (idxAnim) idxAnim.cancel(); } catch (e) {}
    idxAnim = bayIndex.animate(show ? [
      { transform: 'translate(-50%, 100%)', opacity: 0, offset: 0, easing: 'cubic-bezier(.18,.82,.24,1)' },
      { transform: 'translate(-50%, 72%)', opacity: 1, offset: .22 },
      { transform: 'translate(-50%, -3.5%)', opacity: 1, offset: .72, easing: 'ease-in-out' },
      { transform: 'translate(-50%, 1.2%)', opacity: 1, offset: .88, easing: 'ease-in-out' },
      { transform: 'translate(-50%, 0%)', opacity: 1, offset: 1 }
    ] : [
      { transform: 'translate(-50%, 0%)', opacity: 1, offset: 0 },
      { transform: 'translate(-50%, 55%)', opacity: 1, offset: .3, easing: 'cubic-bezier(.5,0,.7,1)' },
      { transform: 'translate(-50%, 100%)', opacity: 0, offset: 1 }
    ], { duration: show ? 430 : 240, fill: 'forwards' });
    return finished(idxAnim);
  }

  // ──────────────────────────── 재생 화면 내용 ────────────────────────────
  const uiCache = { cur: '', dur: '', pct: -1 };

  function cacheBaySvg() {
    const svg = bayTape.querySelector('.cover-svg');
    if (!svg) { state.bayEls = null; return; }
    state.bayEls = {
      svg,
      reelL: svg.querySelector('.reel-l'),
      reelR: svg.querySelector('.reel-r'),
      packsL: Array.from(svg.querySelectorAll('.pack-l')),
      packsR: Array.from(svg.querySelectorAll('.pack-r')),
      rL: -1, rR: -1
    };
  }

  function setPlayerContent(track, idx) {
    const lab = labelOf(track);
    $('#p-title').textContent = lab.title;
    $('#p-artist').textContent = '알 수 없는 아티스트';
    $('#p-count').textContent = pad2(idx + 1) + ' / ' + pad2(state.tracks.length);
    idxTitleEl.textContent = lab.title;
    bayTape.classList.remove('is-in');
    bayTape.innerHTML = coverSVG(track, { progress: 0.005 });
    cacheBaySvg();
    uiCache.cur = ''; uiCache.dur = ''; uiCache.pct = -1;
    pTimeEl.textContent = '0:00 / ' + fmtTime(state.duration || track.durationMs);
  }

  function updateButtons() {
    const st = state.status;
    const live = state.phase === 'player' || state.phase === 'inserting';
    btnPlay.classList.toggle('is-on', live && st === 'playing');
    btnRew.classList.toggle('is-on', live && st === 'rw');
    btnFf.classList.toggle('is-on', live && st === 'ff');
    btnStop.classList.toggle('is-on', live && st === 'ended');
  }

  function onEnded() {
    state.status = 'ended';
    sfx.setMotor(false);
    sfx.click(0.9);
    updateButtons();
  }

  function beginPlayback(reset) {
    if (!state.tracks.length) return;
    if (reset) { state.position = 0; state.angleL = 0; state.angleR = 0; }
    state.status = 'playing';
    sfx.setMotor(true);
    updateButtons();
  }
  function pausePlayback() {
    if (state.status !== 'playing') return;
    state.status = 'paused';
    sfx.setMotor(false);
    updateButtons();
  }
  function stopPlayback() {
    if (windCtx) { windCtx = null; sfx.windStop(true); }
    state.status = 'stopped';
    state.position = 0;
    state.angleL = 0; state.angleR = 0;
    sfx.setMotor(false);
    updateButtons();
  }
  function seekTo(ms) {
    const dur = state.duration || 0;
    const pos = clamp(Number(ms) || 0, 0, dur || 0);
    state.position = pos;
    if (state.status === 'ended' && pos < dur - 20) { state.status = 'paused'; updateButtons(); }
    updateProgressUI(true);
  }

  // ──────────────────────────── 되감기·빨리감기 ────────────────────────────
  const WIND_RATE = 18;
  let windCtx = null;
  function windStart(dir) {
    if (state.phase !== 'player' || !state.tracks.length) return;
    if (windCtx) endWindToPause();
    const prev = (state.status === 'playing') ? 'playing' : 'paused';
    windCtx = { dir, p0: state.position, t0: performance.now(), prev };
    state.status = dir;
    sfx.setMotor(false);
    sfx.windStart(dir);
    updateButtons();
  }
  function endWindEdge() {
    if (!windCtx) return;
    windCtx = null; sfx.windStop(); sfx.click(0.9);
    state.status = 'paused'; sfx.setMotor(false); updateButtons();
  }
  function endWindToPause() {
    if (!windCtx) return;
    windCtx = null; sfx.windStop();
    state.status = 'paused'; sfx.setMotor(false); updateButtons();
  }
  function endWind() {
    if (!windCtx) return;
    const w = windCtx;
    const elapsed = performance.now() - w.t0;
    const dur = state.duration || 0;
    const quick = elapsed < 190;
    if (quick) state.position = clamp(w.p0 + (w.dir === 'ff' ? 5000 : -5000), 0, dur || w.p0);
    windCtx = null;
    sfx.windStop();
    if (quick) sfx.click(0.6);
    const canResume = (w.prev === 'playing') && (dur === 0 || state.position < dur - 6);
    state.status = canResume ? 'playing' : 'paused';
    sfx.setMotor(canResume);
    updateButtons();
    updateProgressUI(true);
  }

  // ──────────────────────────── 삽입 시퀀스 ────────────────────────────
  function coverCard(track, progress) {
    const el = document.createElement('div');
    el.className = 'fly-card';
    el.innerHTML = coverSVG(track, { progress });
    return el;
  }

  async function insertSequence(idx) {
    if (state.phase !== 'shelf') return;
    const track = state.tracks[idx]; if (!track) return;
    state.phase = 'inserting';
    state.currentIdx = idx;
    state.duration = track.durationMs || 0;
    state.position = 0; state.angleL = 0; state.angleR = 0;
    state.seed = track.seed || (2 + String(track.title || '').length * 0.37);
    state.status = 'stopped';
    bayLed.classList.remove('is-locked');

    const centerSlot = SHELF.pool.find(s => s.k === 0);
    const caseEl = centerSlot.el;
    const fromRect = caseEl.getBoundingClientRect();

    setPlayerContent(track, idx);

    // 날아가는 카드
    flyEl.innerHTML = '';
    const card = coverCard(track, 0.02);
    card.style.left = fromRect.left + 'px'; card.style.top = fromRect.top + 'px';
    card.style.width = fromRect.width + 'px'; card.style.height = fromRect.height + 'px';
    flyEl.appendChild(card);

    // 선반: 들림 초기화 + 케이스 숨김
    SHELF.lift = 0; SHELF.liftActive = false;
    caseEl.style.visibility = 'hidden';
    SHELF.lastPos = -999;
    updateShelf(true);

    // 덱 크롬 등장 (아래 UI는 is-live 때)
    app.classList.add('is-deck');
    app.classList.remove('is-live');
    playerEl.setAttribute('aria-hidden', 'false');
    shelfEl.setAttribute('aria-hidden', 'true');

    sfx.unlock(); vib(10);
    await wait(70);
    sfx.doorOpen();
    openDoor();
    await wait(170);

    // 비행 궤도: 살짝 떠오른 뒤 → 유리 앞을 비스듬히 스쳐 → 슬롯에 쏙
    const toRect = bayTape.getBoundingClientRect();
    const dx = toRect.left - fromRect.left;
    const dy = toRect.top - fromRect.top;
    const sc = toRect.width / fromRect.width;
    sfx.paperSlide();
    const a = card.animate([
      { transform: 'translate3d(0,0,0) rotate(0deg) scale(1)', offset: 0, easing: 'cubic-bezier(.22,.7,.3,1)' },
      { transform: 'translate3d(0,-26px,0) rotate(-9deg) scale(.975)', offset: .24, easing: 'cubic-bezier(.45,.02,.75,.9)' },
      { transform: `translate3d(${(dx * .6).toFixed(1)}px, ${(dy * .66).toFixed(1)}px, 0) rotate(-7deg) scale(${(sc * 1.05).toFixed(4)})`, offset: .64, easing: 'cubic-bezier(.4,0,.35,1)' },
      { transform: `translate3d(${dx.toFixed(1)}px, ${(dy * .985).toFixed(1)}px, 0) rotate(-1deg) scale(${(sc * .99).toFixed(4)})`, offset: .86, easing: 'cubic-bezier(.5,0,.65,1)' },
      { transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) rotate(0deg) scale(${sc.toFixed(4)})`, offset: 1 }
    ], { duration: 680, fill: 'forwards' });
    await finished(a);

    // 착좌
    flyEl.innerHTML = '';
    bayTape.classList.add('is-in');
    sfx.clunk(); vib(18);
    await wait(80);

    // INDEX 카드 상승
    sfx.paperSlide();
    riseIndex(true);
    await wait(210);

    // 유리문 닫힘 + 철컥 잠금
    closeDoor();
    setTimeout(() => { sfx.doorClose(); vib(10); bayLed.classList.add('is-locked'); }, 340);
    await wait(620);

    app.classList.add('is-live');
    state.phase = 'player';
    beginPlayback(true);
    updateProgressUI(true);
  }

  // ──────────────────────────── 꺼내기 시퀀스 ────────────────────────────
  function elOffset(el) {
    let x = 0, y = 0, cur = el;
    while (cur && cur !== app) { x += cur.offsetLeft; y += cur.offsetTop; cur = cur.offsetParent; }
    return { x, y };
  }
  function centerCaseProjectedRect() {
    const P = 900, k = P / (P - 90);
    const ox = SHELF.stageW * 0.5, oy = SHELF.stageH * 0.46;
    const w = SHELF.C * k, h = SHELF.H * k;
    const bcx = ox + (SHELF.cx - ox) * k;
    const bcy = oy + (SHELF.baselineY - oy) * k;
    const off = elOffset(stageEl);
    return { left: off.x + bcx - w / 2, top: off.y + bcy - h, width: w, height: h };
  }

  async function ejectSequence() {
    if (state.phase !== 'player') return;
    state.phase = 'ejecting';
    const idx = state.currentIdx;
    const track = state.tracks[idx];
    stopPlayback();
    updateButtons();
    bayDrag = null;
    bayZoom.style.transform = '';
    sfx.unlock(); sfx.eject(); vib(12);
    bayLed.classList.remove('is-locked');
    openDoor();
    riseIndex(false);
    await wait(240);

    const from = bayTape.getBoundingClientRect();
    const to = centerCaseProjectedRect();
    flyEl.innerHTML = '';
    const card = coverCard(track, state.duration ? clamp(state.position / state.duration, 0, 1) : 0.02);
    card.style.left = from.left + 'px'; card.style.top = from.top + 'px';
    card.style.width = from.width + 'px'; card.style.height = from.height + 'px';
    flyEl.appendChild(card);
    bayTape.classList.remove('is-in');

    // 덱 → 선반 전환 (케이스는 착지할 때까지 숨김)
    app.classList.remove('is-deck', 'is-live');
    playerEl.setAttribute('aria-hidden', 'true');
    shelfEl.setAttribute('aria-hidden', 'false');
    const centerSlot = SHELF.pool.find(s => s.k === 0);
    centerSlot.el.style.visibility = 'hidden';

    const dx = to.left - from.left, dy = to.top - from.top;
    const sc = to.width / from.width;
    sfx.click(1.0);
    const a = card.animate([
      { transform: 'translate3d(0,0,0) rotate(0deg) scale(1)', offset: 0, easing: 'cubic-bezier(.2,.85,.3,1)' },
      { transform: 'translate3d(0,-24px,0) rotate(-4deg) scale(1.035)', offset: .20, easing: 'cubic-bezier(.4,.05,.55,1)' },
      { transform: `translate3d(${(dx * .52).toFixed(1)}px, ${(dy * .5 - 14).toFixed(1)}px, 0) rotate(-6deg) scale(${((1 + sc) / 2).toFixed(4)})`, offset: .60, easing: 'cubic-bezier(.4,0,.4,1)' },
      { transform: `translate3d(${dx.toFixed(1)}px, ${(dy - 4).toFixed(1)}px, 0) rotate(-1.6deg) scale(${(sc * 1.012).toFixed(4)})`, offset: .90, easing: 'ease-out' },
      { transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) rotate(0deg) scale(${sc.toFixed(4)})`, offset: 1 }
    ], { duration: 640, fill: 'forwards' });
    setTimeout(() => { closeDoor(); setTimeout(() => sfx.doorClose(), 320); }, 300);
    await finished(a);

    flyEl.innerHTML = '';
    centerSlot.el.style.visibility = '';
    SHELF.lastPos = -999;
    updateShelf(true);
    sfx.clunk(); vib(14);
    try { centerSlot.el.animate([{ filter: 'brightness(1.5)' }, { filter: 'brightness(1)' }], { duration: 300, easing: 'ease-out' }); } catch (e) {}
    state.status = 'stopped';
    state.position = 0;
    state.bayEls = null;
    bayTape.innerHTML = '';
    state.phase = 'shelf';
    updateButtons();
    updateProgressUI(true);
  }

  // ──────────────────────────── 베이 아래로 스와이프 → 꺼내기 ────────────────────────────
  let bayDrag = null;
  function onBayDown(e) {
    if (state.phase !== 'player') return;
    if (e.target.closest && e.target.closest('button')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    bayDrag = { pid: e.pointerId, x0: e.clientX, y0: e.clientY, active: false, dy: 0, ly: e.clientY, lt: performance.now(), vel: 0 };
  }
  function onBayMove(e) {
    if (!bayDrag || e.pointerId !== bayDrag.pid) return false;
    const d = bayDrag;
    const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    if (!d.active) {
      if (dy > 9 && dy > Math.abs(dx) * 1.1) {
        d.active = true;
        try { bayEl.setPointerCapture(e.pointerId); } catch (err) {}
        sfx.unlock(); vib(6);
      } else if (Math.abs(dx) > 14) { bayDrag = null; return false; }
      else return false;
    }
    if (e.cancelable) e.preventDefault();
    d.dy = Math.min(dy, 70);
    bayZoom.style.transform = `translateY(${(clamp(d.dy, 0, 34) * 0.5).toFixed(1)}px)`;
    const now = performance.now();
    const dt = Math.max(1, now - d.lt);
    d.vel = d.vel * 0.5 + ((e.clientY - d.ly) / dt) * 0.5;
    d.ly = e.clientY; d.lt = now;
    return true;
  }
  function onBayUp(e) {
    if (!bayDrag || e.pointerId !== bayDrag.pid) return;
    const d = bayDrag; bayDrag = null;
    bayZoom.style.transform = '';
    if (!d.active) return;
    if (d.dy > 44 || (d.vel > 420 && d.dy > 14)) ejectSequence();
  }

  // ──────────────────────────── 케이스 · 라벨 모달 ────────────────────────────
  let modalCloseTimer = null;
  function renderCaseContent(t) {
    const lab = labelOf(t);
    const isCur = state.currentIdx >= 0 && state.tracks[state.currentIdx] === t && state.phase !== 'shelf' && state.duration;
    const p = isCur ? clamp(state.position / state.duration, 0, 1) : (t.shelfProgress == null ? 0.2 : t.shelfProgress);
    $('#modal-track-title').textContent = '케이스 · ' + lab.title;
    $('#jewel-lid-front').innerHTML = coverSVG(t, { progress: p });
    $('#jewel-tray').innerHTML = coverSVG(t, { progress: p });
    labelInputEl.value = lab.title;
    $$('.swatch').forEach(b => b.classList.toggle('is-sel', b.dataset.color === lab.color));
  }
  function openCase(trackId) {
    const t = state.tracks.find(x => x.id === trackId); if (!t) return;
    if (modalCloseTimer) { clearTimeout(modalCloseTimer); modalCloseTimer = null; }
    state.modalTrackId = trackId;
    renderCaseContent(t);
    modalEl.hidden = false;
    jewelEl.classList.remove('is-open');
    requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => {
      if (state.modalTrackId === trackId) jewelEl.classList.add('is-open');
    })));
    sfx.unlock(); sfx.caseOpen();
  }
  function closeCase() {
    if (modalEl.hidden) return;
    jewelEl.classList.remove('is-open');
    sfx.caseClose();
    state.modalTrackId = null;
    if (modalCloseTimer) clearTimeout(modalCloseTimer);
    modalCloseTimer = setTimeout(() => { modalEl.hidden = true; modalCloseTimer = null; }, 340);
  }

  function refreshTrackLabel(id) {
    const idx = state.tracks.findIndex(x => x.id === id); if (idx < 0) return;
    const t = state.tracks[idx];
    const lab = labelOf(t), pal = PALETTE[lab.color] || PALETTE.coral;
    // 선반 케이스 (가상 풀: 지금 묶여 있는 것만)
    for (const slot of SHELF.pool) {
      if (slot.idx !== idx) continue;
      slot.el.style.setProperty('--spine', pal.spine);
      slot.el.style.setProperty('--spine-ink', pal.spineInk);
      [slot.spineL, slot.spineR].forEach(sp => {
        const tt = sp.querySelector('.spine-title'); if (tt) tt.textContent = lab.title;
      });
      paintCover(slot.face.querySelector('.cover-svg'), lab, pal);
    }
    if (SHELF.reflIdx === idx) paintCover(reflArtEl.querySelector('.cover-svg'), lab, pal);
    // 하단 정보
    updateShelfUI();
    // 재생 화면
    if (state.currentIdx === idx) {
      $('#p-title').textContent = lab.title;
      idxTitleEl.textContent = lab.title;
      paintCover(bayTape.querySelector('.cover-svg'), lab, pal);
    }
    // 모달
    if (state.modalTrackId === id) {
      $('#modal-track-title').textContent = '케이스 · ' + lab.title;
      labelInputEl.value = lab.title;
      paintCover($('#jewel-lid-front').querySelector('.cover-svg'), lab, pal);
      paintCover($('#jewel-tray').querySelector('.cover-svg'), lab, pal);
    }
  }

  // ──────────────────────────── 진행 · VU · 릴 ────────────────────────────
  const DEMO_RATE = 2.0; // 연출 확인용 데모 시계 배속 (실제 재생은 3차에)
  function tickPlayback(now, dt) {
    if (!state.tracks.length) return;
    const t = state.tracks[state.currentIdx]; if (!t) return;
    if (windCtx) {
      const dir = windCtx.dir === 'ff' ? 1 : -1;
      const dur = state.duration || 0;
      const np = clamp(windCtx.p0 + dir * (now - windCtx.t0) * WIND_RATE, 0, dur);
      state.position = np;
      if ((dir > 0 && np >= dur) || (dir < 0 && np <= 0)) { endWindEdge(); return; }
      return;
    }
    if (state.status === 'playing') {
      const dur = state.duration || t.durationMs || 0;
      state.position += dt * 1000 * DEMO_RATE;
      if (dur > 0 && state.position >= dur) { state.position = dur; onEnded(); }
    }
  }

  function updateProgressUI(force) {
    if (state.phase === 'shelf' && !force) return;
    const dur = state.duration || 0;
    const pos = clamp(state.position, 0, Math.max(dur, state.position));
    const curTxt = fmtTime(pos), durTxt = fmtTime(dur);
    if (force || curTxt !== uiCache.cur) { uiCache.cur = curTxt; if (timeCurEl) timeCurEl.textContent = curTxt; }
    if (force || durTxt !== uiCache.dur) { uiCache.dur = durTxt; if (timeDurEl) timeDurEl.textContent = durTxt; }
    const pct = Math.round((dur > 0 ? clamp(pos / dur, 0, 1) : 0) * 1000) / 10;
    if (force || pct !== uiCache.pct) {
      uiCache.pct = pct;
      if (seekFillEl) seekFillEl.style.width = pct + '%';
      if (seekKnobEl) seekKnobEl.style.left = pct + '%';
      if (seekEl) seekEl.setAttribute('aria-valuenow', String(Math.round(pct)));
      const pt = curTxt + ' / ' + durTxt;
      if (pTimeEl && pTimeEl.textContent !== pt) pTimeEl.textContent = pt;
    }
  }

  function synthLevels(t, seed) {
    const s = seed * 7.31;
    const beat = Math.pow(Math.max(0, Math.sin(t * 2.05 + s)), 8);
    const wave = 0.5 + 0.5 * Math.sin(t * 0.62 + s * 1.3);
    const flut = Math.abs(Math.sin(t * 2.9 + s * 0.7));
    const base = 0.24 + 0.2 * wave + 0.42 * beat * (0.55 + 0.45 * flut) + 0.1 * Math.abs(Math.sin(t * 7.7 + s * 1.9));
    return [
      clamp(base + 0.07 * Math.sin(t * 5.3 + s * 2.1), 0, 1),
      clamp(base * 0.9 + 0.08 * Math.sin(t * 4.7 + s * 3.3), 0, 1)
    ];
  }
  const vu = { vl: 0, vr: 0, nl: -48, nr: -48, velL: 0, velR: 0 };
  function updateVU(now, dt) {
    let target = [0, 0];
    if (state.status === 'playing' || state.status === 'ff' || state.status === 'rw') {
      if (state.native && state.nativeLevel && (now - state.nativeLevel.t) < 360) target = [state.nativeLevel.l, state.nativeLevel.r];
      else target = synthLevels(now / 1000, state.seed);
      if (state.status === 'rw') target = [target[1] * 0.6, target[0] * 0.6];
    }
    vu.vl += (target[0] - vu.vl) * Math.min(1, dt * 20);
    vu.vr += (target[1] - vu.vr) * Math.min(1, dt * 20);
    const tL = -48 + vu.vl * 96, tR = -48 + vu.vr * 96;
    const k = 135, d = 14;
    vu.velL += ((tL - vu.nl) * k - vu.velL * d) * dt;
    vu.nl = clamp(vu.nl + vu.velL * dt, -54, 54);
    vu.velR += ((tR - vu.nr) * k - vu.velR * d) * dt;
    vu.nr = clamp(vu.nr + vu.velR * dt, -54, 54);
    if (vuEls.L) vuEls.L.setAttribute('transform', `rotate(${vu.nl.toFixed(2)} 85 90)`);
    if (vuEls.R) vuEls.R.setAttribute('transform', `rotate(${vu.nr.toFixed(2)} 85 90)`);
  }

  function updateReels(dt) {
    const b = state.bayEls; if (!b) return;
    const dur = state.duration || 0;
    const p = dur > 0 ? clamp(state.position / dur, 0, 1) : 0;
    const rL = packR(p, true), rR = packR(p, false);
    if (Math.abs(b.rL - rL) > 0.05) { b.rL = rL; b.packsL.forEach(c => c.setAttribute('r', rL.toFixed(2))); }
    if (Math.abs(b.rR - rR) > 0.05) { b.rR = rR; b.packsR.forEach(c => c.setAttribute('r', rR.toFixed(2))); }
    let spin = false, mult = 1, sign = -1;
    if (state.status === 'playing') { spin = true; sign = -1; mult = 1; }
    else if (state.status === 'ff') { spin = true; sign = -1; mult = 11; }
    else if (state.status === 'rw') { spin = true; sign = 1; mult = 11; }
    if (spin) {
      state.angleL = (state.angleL + sign * mult * (5200 / Math.max(24, rL)) * dt) % 360;
      state.angleR = (state.angleR + sign * mult * (5200 / Math.max(24, rR)) * dt) % 360;
      if (b.reelL) b.reelL.style.transform = `rotate(${state.angleL.toFixed(2)}deg)`;
      if (b.reelR) b.reelR.style.transform = `rotate(${state.angleR.toFixed(2)}deg)`;
    }
  }

  let lastTs = 0;
  function frame(now) {
    const dt = Math.min(0.05, lastTs ? (now - lastTs) / 1000 : 0.016);
    lastTs = now;
    if (state.phase === 'shelf') stepShelf(dt);
    tickPlayback(now, dt);
    if (state.phase !== 'shelf') updateReels(dt);
    updateVU(now, Math.min(dt, 0.03));
    updateProgressUI();
    requestAnimationFrame(frame);
  }

  // ──────────────────────────── 네이티브 모드 (3차 재개용 · 계약 유지) ────────────────────────────
  function applyNativeTracks(arr) {
    if (!Array.isArray(arr) || !arr.length) return;
    const tracks = arr.slice(0, 300).map((x, i) => ({
      id: String(x.id),
      title: String(x.title || '제목 없음'),
      artist: (x.artist && x.artist !== '<unknown>') ? String(x.artist) : '알 수 없는 아티스트',
      album: x.album ? String(x.album) : '',
      durationMs: Number(x.duration) || 0,
      color: PALETTE_KEYS[i % PALETTE_KEYS.length],
      native: true,
      shelfProgress: 0.16 + ((i * 37) % 60) / 100
    }));
    state.tracks = tracks;
    SHELF.pos = 0; SHELF.target = 0; SHELF.base = -1; SHELF.reflIdx = -1; SHELF.lastPos = -999;
    const banner = $('#native-banner'); if (banner) banner.hidden = true;
    updateShelf(true);
  }
  function onNativeState(o) {
    if (!o || !state.native) return;
    if (state.phase !== 'player' || state.currentIdx == null) return;
    const cur = state.tracks[state.currentIdx]; if (!cur) return;
    if (o.trackId && String(o.trackId) !== cur.id) return;
    if (windCtx) return;
    const s = String(o.status || '');
    if (typeof o.duration === 'number' && o.duration > 0) state.duration = o.duration;
    if (typeof o.position === 'number' && s !== 'stopped') state.position = clamp(o.position, 0, state.duration || o.position);
    if (s === 'playing' || s === 'buffering') state.status = 'playing';
    else if (s === 'paused') { if (state.status !== 'paused') state.status = 'paused'; }
    else if (s === 'ended') { state.status = 'ended'; state.position = state.duration; }
    else if (s === 'stopped') { state.status = 'stopped'; state.position = 0; }
    updateButtons();
  }
  let nativeTimer = null;
  function startNativePolling() {
    if (nativeTimer) return;
    nativeTimer = setInterval(() => {
      if (!state.native || !nativePlayer) return;
      const cur = state.tracks[state.currentIdx];
      if (state.phase !== 'player' || !cur || !cur.native) return;
      if (windCtx || state.status !== 'playing') return;
      try {
        const pos = Number(nativePlayer.getPosition()) || 0;
        const dur = Number(nativePlayer.getDuration()) || 0;
        if (dur > 0) state.duration = dur;
        state.position = clamp(pos, 0, state.duration || pos);
      } catch (e) {}
    }, 220);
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

  // ──────────────────────────── 버튼 · 이벤트 ────────────────────────────
  function bindHoldButton(btn, dir) {
    let active = false;
    const down = e => {
      if (active || state.phase !== 'player') return;
      e.preventDefault();
      active = true;
      try { btn.setPointerCapture(e.pointerId); } catch (err) {}
      btn.classList.add('is-down');
      sfx.unlock(); sfx.click(0.7);
      windStart(dir);
    };
    const up = () => {
      if (!active) return;
      active = false;
      btn.classList.remove('is-down');
      if (windCtx) endWind();
    };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    btn.addEventListener('lostpointercapture', up);
    btn.addEventListener('keydown', e => {
      if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && !active) { e.preventDefault(); active = true; btn.classList.add('is-down'); sfx.unlock(); sfx.click(0.7); windStart(dir); }
    });
    btn.addEventListener('keyup', e => {
      if ((e.key === ' ' || e.key === 'Enter') && active) { active = false; btn.classList.remove('is-down'); if (windCtx) endWind(); }
    });
  }

  let seekPid = null;
  function applySeekFromX(clientX) {
    const rect = seekEl.getBoundingClientRect();
    const pad = 8;
    const ratio = clamp((clientX - rect.left - pad) / Math.max(1, rect.width - pad * 2), 0, 1);
    seekTo(ratio * (state.duration || 0));
  }

  function bindEvents() {
    document.addEventListener('pointerdown', () => sfx.unlock(), { capture: true, passive: true });
    document.addEventListener('click', () => sfx.unlock(), { capture: true, passive: true });

    // 선반
    stageEl.addEventListener('pointerdown', onStageDown);
    // 베이
    bayEl.addEventListener('pointerdown', onBayDown);
    // 전역 이동/해제
    window.addEventListener('pointermove', e => {
      if (onStageMove(e)) return;
      if (onBayMove(e)) return;
      if (seekPid === e.pointerId) { e.preventDefault(); applySeekFromX(e.clientX); }
    }, { passive: false });
    window.addEventListener('pointerup', e => {
      onStageUp(e);
      onBayUp(e);
      if (seekPid === e.pointerId) { seekPid = null; sfx.click(0.4); }
    });
    window.addEventListener('pointercancel', e => {
      if (shDrag && e.pointerId === shDrag.pid) {
        const d = shDrag; shDrag = null;
        if (d.mode === 'scroll') { SHELF.dragging = false; SHELF.target = clamp(Math.round(SHELF.pos), 0, state.tracks.length - 1); }
        if (d.mode === 'lift') SHELF.liftActive = false;
      }
      if (bayDrag && e.pointerId === bayDrag.pid) { bayDrag = null; bayZoom.style.transform = ''; }
      if (seekPid === e.pointerId) seekPid = null;
    });

    // 페이저 화살표
    $('#pager-prev').addEventListener('click', () => {
      sfx.unlock(); sfx.click(0.4);
      SHELF.target = clamp(Math.round(SHELF.pos) - 1, 0, Math.max(0, state.tracks.length - 1));
    });
    $('#pager-next').addEventListener('click', () => {
      sfx.unlock(); sfx.click(0.4);
      SHELF.target = clamp(Math.round(SHELF.pos) + 1, 0, Math.max(0, state.tracks.length - 1));
    });

    // 전송 버튼
    btnPlay.addEventListener('click', () => {
      if (state.phase !== 'player') return;
      sfx.unlock(); sfx.click(0.85);
      if (windCtx) endWindToPause();
      if (state.status === 'playing') { pausePlayback(); return; }
      if (state.status === 'paused') { beginPlayback(false); return; }
      beginPlayback(true); // stopped / ended → 처음부터
    });
    btnStop.addEventListener('click', () => {
      if (state.phase !== 'player') return;
      sfx.click(0.85);
      stopPlayback();
      updateProgressUI(true);
    });
    bindHoldButton(btnRew, 'rw');
    bindHoldButton(btnFf, 'ff');
    btnEject.addEventListener('click', () => { sfx.unlock(); ejectSequence(); });

    // 진행 막대
    seekEl.addEventListener('pointerdown', e => {
      if (state.phase !== 'player') return;
      e.preventDefault();
      sfx.unlock();
      if (windCtx) endWindToPause();
      seekPid = e.pointerId;
      try { seekEl.setPointerCapture(e.pointerId); } catch (err) {}
      applySeekFromX(e.clientX);
    });

    // 케이스 · 라벨
    $('#btn-case').addEventListener('click', () => { if (state.phase === 'player') { const t = state.tracks[state.currentIdx]; if (t) openCase(t.id); } });
    $('#btn-label').addEventListener('click', () => { if (state.phase === 'player') { const t = state.tracks[state.currentIdx]; if (t) openCase(t.id); } });
    $('#modal-close').addEventListener('click', closeCase);
    modalEl.addEventListener('click', e => { if (e.target && e.target.dataset && e.target.dataset.close) closeCase(); });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !modalEl.hidden) { closeCase(); return; }
      if (state.phase === 'shelf' && !modalEl.hidden === false) {
        if (e.key === 'ArrowLeft') SHELF.target = clamp(Math.round(SHELF.pos) - 1, 0, state.tracks.length - 1);
        if (e.key === 'ArrowRight') SHELF.target = clamp(Math.round(SHELF.pos) + 1, 0, state.tracks.length - 1);
      }
    });
    labelInputEl.addEventListener('input', e => {
      const id = state.modalTrackId; if (!id) return;
      const cur = labelStore[id] || {};
      labelStore[id] = Object.assign({}, cur, { title: e.target.value });
      saveLabels();
      refreshTrackLabel(id);
    });
    $('#swatches').addEventListener('click', e => {
      const sw = e.target.closest('.swatch'); if (!sw) return;
      const id = state.modalTrackId; if (!id) return;
      const cur = labelStore[id] || {};
      labelStore[id] = Object.assign({}, cur, { color: sw.dataset.color });
      saveLabels();
      $$('.swatch').forEach(b => b.classList.toggle('is-sel', b === sw));
      refreshTrackLabel(id);
      sfx.unlock(); sfx.click(0.5);
    });

    window.addEventListener('resize', () => { readShelfMetrics(); layoutDeck(); SHELF.lastPos = -999; updateShelf(true); });
    if (window.ResizeObserver) {
      try { new ResizeObserver(() => layoutDeck()).observe(bayEl); } catch (e) {}
    }
  }

  function loadDemoTracks() {
    state.tracks = DEMO_TRACKS.map(t => Object.assign({ demo: true }, t));
    SHELF.pos = 0; SHELF.target = 0; SHELF.base = -1; SHELF.reflIdx = -1; SHELF.lastPos = -999;
  }

  // ──────────────────────────── 시작 ────────────────────────────
  function init() {
    buildMeters();
    renderSwatches();
    buildPool();
    bindEvents();
    loadDemoTracks();
    readShelfMetrics();
    layoutDeck();
    updateShelf(true);

    if (state.native && FEATURES.audio) {
      // 3차 재개용 입구: MediaStore 목록 · 권한 · ExoPlayer
      let list = [];
      try { list = JSON.parse(nativePlayer.listTracks() || '[]'); } catch (e) { list = []; }
      if (Array.isArray(list) && list.length) {
        applyNativeTracks(list);
      } else {
        const banner = $('#native-banner');
        if (banner) {
          banner.hidden = false;
          banner.textContent = '폰에 저장된 음원을 찾는 중이에요 · 권한을 허용하면 음원이 여기에 나타나요';
        }
      }
      try { nativePlayer.requestPermission(); } catch (e) {}
      startNativePolling();
    }
    requestAnimationFrame(frame);
  }

  // 검증용 (테스트 스크립트 전용)
  window.__TD__ = {
    state, SHELF, vu, FEATURES,
    insertSequence, ejectSequence, openCase, closeCase, windStart, endWind, seekTo,
    beginPlayback, pausePlayback, stopPlayback, updateShelf,
    PALETTE, DEMO_TRACKS
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

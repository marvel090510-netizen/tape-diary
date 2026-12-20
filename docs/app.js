/* ═══════════════════════════════════════════════════════════════════
   테이프 다이어리 3차 — 단일 화면(상단 선반 44% + 하단 가로 덱 56%)
   (빌드 도구 없음 · index.html 을 그대로 열어도 동작)

   3차 범위: 참고 영상(PocketCass)과 1:1로 맞춘 단일 화면 연출과 애니메이션만.
   실제 음원 재생(MediaStore·ExoPlayer·파일 선택기)은 4차로 미루고,
   window.NativePlayer / window.TapeNative 브리지 계약과 네이티브 진입 코드는
   그대로 남겨 두어 FEATURES.audio = true 로 다시 켤 수 있게 했다.
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  // 3차: 재생 기능 꺼 둠 (다음 차에 재개)
  const FEATURES = { audio: false };

  // ──────────────────────────── 작은 도우미 ────────────────────────────
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const pad2 = n => String(n).padStart(2, '0');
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
    coral:    { name: '레드',     band: '#d3221b', bandDark: '#a81712', spine: '#984f42', spineInk: '#f3e7df' },
    cream:    { name: '크림',     band: '#d9d1bd', bandDark: '#b3aa92', spine: '#c9bfa6', spineInk: '#2b2822' },
    mustard:  { name: '골드',     band: '#d39a22', bandDark: '#a27412', spine: '#c2a25a', spineInk: '#231f14' },
    teal:     { name: '세이지',   band: '#2c8f84', bandDark: '#1d675f', spine: '#6c7b73', spineInk: '#eef2ee' },
    lavender: { name: '라벤더',   band: '#8a7bb0', bandDark: '#665a8c', spine: '#aa96a6', spineInk: '#f4eff7' },
    mint:     { name: '민트',     band: '#6fa87e', bandDark: '#4c7e5b', spine: '#7f9a86', spineInk: '#eef5ee' },
    sky:      { name: '스카이',   band: '#5a8cba', bandDark: '#3e6a92', spine: '#8fa6b8', spineInk: '#eef3f8' },
    wine:     { name: '와인',     band: '#7e2f3c', bandDark: '#5a1e28', spine: '#7a3f45', spineInk: '#f4e6e8' }
  };
  const PALETTE_KEYS = Object.keys(PALETTE);
  const SPINE_CYCLE = ['#984f42', '#c2a25a', '#6c7b73', '#aa96a6', '#8fa6b8', '#7f9a86', '#7a3f45', '#c9bfa6'];

  // ──────────────────────────── 데모 테이프 6개 (무음) ────────────────────────────
  const DEMO_TRACKS = [
    { id: 'demo-1', title: '여름밤 라디오',     artist: '아날로그 스테레오', durationMs: 222000, color: 'coral', spine: '#984f42', spineInk: '#f3e7df', shelfProgress: 0.22, seed: 1.3 },
    { id: 'demo-2', title: '골목길 오후',       artist: '테이프 다이어리',   durationMs: 178000, color: 'coral', spine: '#c2a25a', spineInk: '#231f14', shelfProgress: 0.42, seed: 2.7 },
    { id: 'demo-3', title: '별빛 드라이브',     artist: '88.7 FM',           durationMs: 256000, color: 'coral', spine: '#6c7b73', spineInk: '#eef2ee', shelfProgress: 0.15, seed: 4.1 },
    { id: 'demo-4', title: '창문가의 노래',     artist: '느린 오후',         durationMs: 185000, color: 'coral', spine: '#aa96a6', spineInk: '#f4eff7', shelfProgress: 0.58, seed: 5.6 },
    { id: 'demo-5', title: '비 오는 날의 재즈', artist: '빗소리 클럽',       durationMs: 268000, color: 'coral', spine: '#8fa6b8', spineInk: '#eef3f8', shelfProgress: 0.32, seed: 7.2 },
    { id: 'demo-6', title: '첫눈 오는 날',      artist: '겨울 산책',         durationMs: 201000, color: 'coral', spine: '#7f9a86', spineInk: '#eef5ee', shelfProgress: 0.70, seed: 8.9 }
  ];

  // ──────────────────────────── 저장소 (라벨 · 키 고정) ────────────────────────────
  const LS_KEY = 'tapeDiary.labels.v1';
  let labelStore = {};
  try { labelStore = JSON.parse(localStorage.getItem(LS_KEY) || '{}') || {}; } catch (e) { labelStore = {}; }
  function saveLabels() { try { localStorage.setItem(LS_KEY, JSON.stringify(labelStore)); } catch (e) {} }
  function labelOf(track) {
    const o = labelStore[track.id] || {};
    const title = (typeof o.title === 'string' && o.title.trim()) ? o.title.trim() : track.title;
    const color = (o.color && PALETTE[o.color]) ? o.color : (track.color && PALETTE[track.color] ? track.color : 'coral');
    return { title, color };
  }
  function paletteOf(track) { return PALETTE[labelOf(track).color] || PALETTE.coral; }
  function spineOf(track) {
    const o = labelStore[track.id] || {};
    if (o.color && PALETTE[o.color]) return { bg: PALETTE[o.color].spine, ink: PALETTE[o.color].spineInk };
    return { bg: track.spine || PALETTE.coral.spine, ink: track.spineInk || PALETTE.coral.spineInk };
  }

  // ──────────────────────────── 상태 ────────────────────────────
  const state = {
    tracks: [],
    phase: 'idle',            // idle | inserting | ejecting | switching
    settingsOpen: false,
    native: false,
    nativeLevel: null,
    deck: { loaded: false, idx: 0, status: 'stopped', position: 0, duration: 0, angleL: 0, angleR: 0, seed: 1.7, els: null },
    modalId: null
  };

  // ──────────────────────────── 네이티브 브리지 (계약 유지 · 3차에는 호출하지 않음) ────────────────────────────
  const nativePlayer = (typeof window.NativePlayer !== 'undefined' && window.NativePlayer) ? window.NativePlayer : null;
  state.native = !!nativePlayer;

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

  // ──────────────────────────── 글자 폭 맞춤 (제목) ────────────────────────────
  function charUnits(ch) {
    const c = ch.codePointAt(0);
    if (c === 32) return 0.32;
    if (c > 0x2E7F) return 1.0;
    return 0.56;
  }
  function textUnits(s) {
    let u = 0;
    for (const ch of String(s || '')) u += charUnits(ch);
    return u;
  }
  function fitTitle(title, maxPx, maxFs, minFs) {
    const s = String(title || '');
    let fs = Math.min(maxFs, maxPx / Math.max(0.5, textUnits(s)));
    fs = Math.max(minFs || 12, fs);
    let text = s;
    if (textUnits(s) * fs > maxPx) {
      const maxU = maxPx / fs - 0.95;
      let u = 0, out = '';
      for (const ch of s) {
        const cu = charUnits(ch);
        if (u + cu > maxU) break;
        out += ch; u += cu;
      }
      text = out.replace(/\s+$/, '') + '…';
    }
    return { text, size: Math.round(fs * 10) / 10 };
  }

  // ──────────────────────────── 테이프 라벨 SVG (가로형 · 덱용) ────────────────────────────
  const HUB_L = 285, HUB_R = 695, HUB_Y = 248, HUB_R_LS = 42;
  const PACK = { L0: 46, RM: 86, P0: 22, PM: 34 };
  function packR(progress, isLeft, r0, rm) {
    const p = clamp(progress, 0, 1);
    const frac = isLeft ? (1 - p) : p;
    const a = r0 == null ? PACK.L0 : r0;
    const b = rm == null ? PACK.RM : rm;
    return Math.sqrt(a * a + frac * (b * b - a * a));
  }
  function reelGear(cls, cx, cy, R) {
    let cut = '';
    for (let i = 0; i < 6; i++) {
      const w = R * 0.24, h = R * 0.62;
      cut += `<rect x="${(cx - w / 2).toFixed(2)}" y="${(cy - R * 0.88).toFixed(2)}" width="${w.toFixed(2)}" height="${h.toFixed(2)}" rx="${(w * 0.24).toFixed(2)}" fill="#191b1e" transform="rotate(${i * 60} ${cx} ${cy})"/>`;
    }
    return `<g class="reel ${cls}" style="transform-origin:${cx}px ${cy}px">
      <circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#gHub)" stroke="#7c7768" stroke-width="${(R * 0.035).toFixed(2)}"/>
      ${cut}
      <circle cx="${cx}" cy="${cy}" r="${(R * 0.40).toFixed(1)}" fill="#16181b"/>
      <circle cx="${cx}" cy="${cy}" r="${(R * 0.40).toFixed(1)}" fill="none" stroke="#6c6759" stroke-width="${(R * 0.035).toFixed(2)}"/>
      <circle cx="${cx}" cy="${cy}" r="${(R * 0.16).toFixed(1)}" fill="#0c0d0e"/>
    </g>`;
  }

  function landscapeSVG(track, opts) {
    opts = opts || {};
    const lab = labelOf(track);
    const pal = paletteOf(track);
    const p = clamp(opts.progress == null ? 0 : opts.progress, 0, 1);
    const rL = packR(p, true).toFixed(1), rR = packR(p, false).toFixed(1);
    const fit = fitTitle(lab.title, 900, 58, 26);
    let ticks = '';
    for (let i = 0; i <= 14; i++) {
      const x = 396 + i * 13.4;
      const big = i % 5 === 0;
      ticks += `<line x1="${x.toFixed(1)}" y1="${248 - (big ? 11 : 6)}" x2="${x.toFixed(1)}" y2="248" stroke="rgba(255,255,255,.55)" stroke-width="${big ? 2 : 1.4}"/>`;
    }
    return `<svg class="tape-svg" viewBox="0 0 1000 488" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="--band:${pal.band};--band-d:${pal.bandDark}">
      <rect x="0" y="0" width="1000" height="488" rx="16" fill="#141517"/>
      <!-- 윗면 크림 띠 : INDEX + 손글씨 제목 -->
      <rect x="3" y="3" width="994" height="137" fill="url(#gCream)"/>
      <text x="28" y="35" class="t-idx">INDEX</text>
      <line x1="28" y1="96" x2="972" y2="96" stroke="rgba(70,60,45,.22)" stroke-width="1.2"/>
      <line x1="28" y1="117" x2="972" y2="117" stroke="rgba(70,60,45,.16)" stroke-width="1.2"/>
      <text x="500" y="78" text-anchor="middle" class="t-script" style="font-size:${fit.size}px">${esc(fit.text)}</text>
      <!-- 중단 컬러 띠 : A · 창 · 릴 · NOISE REDUCTION -->
      <rect x="3" y="140" width="994" height="213" fill="var(--band)"/>
      <rect x="3" y="140" width="994" height="213" fill="url(#gBandShade)"/>
      <text x="26" y="296" class="t-A">A</text>
      <rect x="146" y="150" width="692" height="196" rx="18" fill="#0c0d0e"/>
      <rect x="160" y="164" width="664" height="168" rx="11" fill="url(#gWin)"/>
      <text x="500" y="270" class="t-wm">PocketCass</text>
      <circle class="pack pack-l" cx="${HUB_L}" cy="${HUB_Y}" r="${rL}" fill="url(#gPack)"/>
      <circle class="pack pack-r" cx="${HUB_R}" cy="${HUB_Y}" r="${rR}" fill="url(#gPack)"/>
      <circle class="pack pack-l" cx="${HUB_L}" cy="${HUB_Y}" r="${rL}" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="1.4"/>
      <circle class="pack pack-r" cx="${HUB_R}" cy="${HUB_Y}" r="${rR}" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="1.4"/>
      <line x1="392" y1="${HUB_Y}" x2="588" y2="${HUB_Y}" stroke="rgba(255,255,255,.5)" stroke-width="2"/>
      ${ticks}
      <line x1="500" y1="232" x2="500" y2="262" stroke="rgba(255,255,255,.7)" stroke-width="2.4"/>
      ${reelGear('reel-l', HUB_L, HUB_Y, HUB_R_LS)}${reelGear('reel-r', HUB_R, HUB_Y, HUB_R_LS)}
      <rect x="160" y="164" width="664" height="168" rx="11" fill="none" stroke="rgba(255,255,255,.10)" stroke-width="1.4"/>
      <path d="M172 168 h58 l-38 160 h-38 z" fill="#fff" opacity=".05"/>
      <!-- NOISE REDUCTION 배지 -->
      <text x="884" y="252" class="t-nr">NOISE</text>
      <text x="884" y="265" class="t-nr">REDUCTION</text>
      <rect x="884" y="274" width="53" height="25" rx="2" fill="#f3efe4"/>
      <rect x="939" y="274" width="48" height="25" rx="2" fill="#151617"/>
      <text x="910.5" y="291.5" text-anchor="middle" class="t-nr" style="font-size:12px">ON</text>
      <text x="963" y="291.5" text-anchor="middle" class="t-nr" fill="#e9e5da" style="font-size:12px">OFF</text>
      <!-- 아랫면 크림 띠 : PocketCass · 화살표 · Compact CASSETTE · CHF60 -->
      <rect x="3" y="353" width="994" height="132" fill="url(#gCream)"/>
      <line x1="3" y1="353" x2="997" y2="353" stroke="rgba(0,0,0,.24)" stroke-width="1.4"/>
      <text x="50" y="424" class="t-word">PocketCass</text>
      <text x="52" y="454" class="t-type">TYPE I (NORMAL) POSITION</text>
      <g transform="translate(492 421)"><path d="M-42 -11 H 10 V -26 L 48 0 L 10 26 V 11 H -42 Z" fill="#cf241d"/></g>
      <rect x="838" y="378" width="86" height="15" fill="none" stroke="rgba(25,25,25,.5)" stroke-width="1.2"/>
      <text x="881" y="389.5" text-anchor="middle" class="t-compact" style="font-size:10.5px">Compact</text>
      <text x="881" y="408" text-anchor="middle" class="t-compact" style="font-size:10.5px">CASSETTE</text>
      <text x="976" y="460" text-anchor="end" class="t-chf" style="font-size:60px"><tspan fill="#c9231c">CHF</tspan>60</text>
      <!-- 종이 광택 · 테두리 -->
      <rect x="3" y="3" width="994" height="482" rx="13" fill="url(#gPaper)"/>
      <rect x="3" y="3" width="994" height="482" rx="13" fill="none" stroke="rgba(0,0,0,.5)" stroke-width="2"/>
      <rect x="1.2" y="1.2" width="997.6" height="485.6" rx="15" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="1.4"/>
    </svg>`;
  }

  // ──────────────────────────── 세로 케이스 표지 SVG (선반용) ────────────────────────────
  function coverSVG(track, opts) {
    opts = opts || {};
    const lab = labelOf(track);
    const pal = paletteOf(track);
    const p = clamp(opts.progress == null ? 0.2 : opts.progress, 0, 1);
    const rT = packR(p, true, PACK.P0, PACK.PM).toFixed(1), rB = packR(p, false, PACK.P0, PACK.PM).toFixed(1);
    const fit = fitTitle(lab.title, 420, 25, 12);
    let ticks = '';
    for (let i = 0; i <= 10; i++) {
      const y = 196 + i * 9.4;
      const big = i % 5 === 0;
      ticks += `<line x1="${161 - (big ? 10 : 5)}" y1="${y.toFixed(1)}" x2="161" y2="${y.toFixed(1)}" stroke="rgba(255,255,255,.55)" stroke-width="${big ? 1.5 : 1}"/>`;
    }
    return `<svg class="cover-svg" viewBox="0 0 310 500" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" style="--band:${pal.band};--band-d:${pal.bandDark}">
      <rect x="0" y="0" width="310" height="500" rx="10" fill="#191a1c"/>
      <rect x="1" y="1" width="308" height="498" rx="9" fill="none" stroke="rgba(255,255,255,.16)" stroke-width="1.5"/>
      <!-- 왼쪽 힌지(검은 플라스틱) -->
      <rect x="2" y="2" width="42" height="496" rx="8" fill="url(#gHinge)"/>
      <rect x="16" y="64" width="12" height="62" rx="5" fill="#070808"/>
      <rect x="16" y="204" width="12" height="86" rx="5" fill="#070808"/>
      <rect x="16" y="372" width="12" height="62" rx="5" fill="#070808"/>
      <line x1="43" y1="4" x2="43" y2="496" stroke="rgba(0,0,0,.6)" stroke-width="2"/>
      <!-- 크림 종이 라벨 -->
      <rect x="44" y="5" width="262" height="490" fill="#f2eee4"/>
      <!-- 왼쪽 크림 열 -->
      <rect x="44" y="5" width="64" height="490" fill="url(#gCream)"/>
      <!-- 가운데 컬러 밴드 -->
      <rect x="108" y="5" width="106" height="490" fill="var(--band)"/>
      <rect x="108" y="5" width="106" height="490" fill="url(#gBandShade)"/>
      <!-- 오른쪽 크림 열 -->
      <rect x="214" y="5" width="92" height="490" fill="url(#gCream)"/>
      <line x1="108" y1="5" x2="108" y2="495" stroke="rgba(0,0,0,.18)" stroke-width="1"/>
      <line x1="214" y1="5" x2="214" y2="495" stroke="rgba(0,0,0,.18)" stroke-width="1"/>
      <line x1="247" y1="12" x2="247" y2="488" stroke="rgba(70,60,45,.16)" stroke-width="1"/>
      <line x1="280" y1="12" x2="280" y2="488" stroke="rgba(70,60,45,.16)" stroke-width="1"/>

      <!-- 왼쪽 크림 열 : PocketCass · 화살표 · Compact CASSETTE · CHF60 (세로) -->
      <text transform="translate(88 22) rotate(90)" class="cvr-word">PocketCass</text>
      <g transform="translate(76 286) rotate(90)"><path d="M-21 -6 H 5 V -13 L 25 0 L 5 13 V 6 H -21 Z" fill="#cf241d"/></g>
      <text transform="translate(76 352) rotate(90)" class="cvr-compact">Compact</text>
      <text transform="translate(88 352) rotate(90)" class="cvr-compact">CASSETTE</text>
      <text transform="translate(88 388) rotate(90)" class="cvr-chf"><tspan fill="#c9231c">CHF</tspan>60</text>

      <!-- 가운데 밴드 : A · 세로 창 · 릴 2개 · NOISE REDUCTION -->
      <text transform="translate(129 30) rotate(90)" class="cvr-A">A</text>
      <rect x="115" y="90" width="92" height="298" rx="11" fill="#0c0d0e"/>
      <rect x="122" y="98" width="78" height="282" rx="7" fill="url(#gWin)"/>
      <circle class="pack pack-l" cx="161" cy="152" r="${rT}" fill="url(#gPack)"/>
      <circle class="pack pack-r" cx="161" cy="328" r="${rB}" fill="url(#gPack)"/>
      <circle class="pack pack-l" cx="161" cy="152" r="${rT}" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="1"/>
      <circle class="pack pack-r" cx="161" cy="328" r="${rB}" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="1"/>
      <line x1="161" y1="184" x2="161" y2="296" stroke="rgba(255,255,255,.5)" stroke-width="1.4"/>
      ${ticks}
      ${reelGear('reel-l', 161, 152, 26)}${reelGear('reel-r', 161, 328, 26)}
      <rect x="122" y="98" width="78" height="282" rx="7" fill="none" stroke="rgba(255,255,255,.10)" stroke-width="1.2"/>
      <g transform="translate(188 424) rotate(90)">
        <text x="0" y="0" class="cvr-nr">NOISE</text>
        <text x="0" y="8" class="cvr-nr">REDUCTION</text>
        <rect x="0" y="12" width="25" height="11" fill="#f3efe4"/>
        <rect x="26" y="12" width="22" height="11" fill="#151617"/>
        <text x="12.5" y="20.5" text-anchor="middle" class="cvr-nr" style="font-size:5.6px">ON</text>
        <text x="37" y="20.5" text-anchor="middle" class="cvr-nr" fill="#e9e5da" style="font-size:5.6px">OFF</text>
      </g>

      <!-- 오른쪽 크림 열 : INDEX · 파란 손글씨 제목 (세로) -->
      <text transform="translate(233 14) rotate(90)" class="cvr-idx">INDEX</text>
      <text transform="translate(268 48) rotate(90)" class="cvr-script" style="font-size:${fit.size}px">${esc(fit.text)}</text>

      <!-- 광택 · 테두리 -->
      <rect x="44" y="5" width="262" height="490" fill="url(#gPaper)"/>
      <rect x="44" y="5" width="262" height="490" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="1.5"/>
      <path d="M2 62 L62 2 L98 2 L2 102 Z" fill="#fff" opacity=".05"/>
      <path d="M308 40 L308 86 L262 2 L292 2 Z" fill="#fff" opacity=".04"/>
      <rect x="1.2" y="1.2" width="307.6" height="497.6" rx="9" fill="none" stroke="rgba(255,255,255,.12)" stroke-width="1.2"/>
    </svg>`;
  }

  function spineHTML(idx, lab) {
    return `<div class="spine"><span class="spine-no">${pad2(idx + 1)}</span><span class="spine-sep">|</span><span class="spine-title">${esc(lab.title)}</span><span class="spine-artist"> · 알 수 없는 아티스트</span></div>`;
  }

  // ──────────────────────────── DOM 참조 ────────────────────────────
  const app = $('#app');
  const stageEl = $('#shelf-stage');
  const railEl = $('#shelf-rail');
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
  const settingsEl = $('#settings');
  const labelInputEl = $('#label-input');
  const modalEl = $('#modal');
  const jewelEl = $('#jewel');
  const toastEl = $('#toast');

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
    pos: 0, target: 0, vel: 0,
    pool: [], span: 3,
    C: 100, H: 162, D: 26, cx: 0, baselineY: 0, stageW: 0, stageH: 0,
    lift: 0, liftActive: false,
    dragging: false,
    lastPos: -999, lastLift: 0, base: -1, reflIdx: -1
  };

  function readShelfMetrics() {
    if (!stageEl) return;
    const W = stageEl.clientWidth, H = stageEl.clientHeight;
    if (!W || !H) return;
    SHELF.stageW = W; SHELF.stageH = H;
    let C = W * 0.28, CH = C / 0.62;
    const maxH = H * 0.68;
    if (CH > maxH) { CH = maxH; C = CH * 0.62; }
    C = Math.round(C); CH = Math.round(CH);
    const D = Math.round(C * 0.26);
    SHELF.C = C; SHELF.H = CH; SHELF.D = D;
    SHELF.cx = W / 2;
    SHELF.baselineY = Math.round(H * 0.70);
    railEl.style.setProperty('--cw', C + 'px');
    railEl.style.setProperty('--ch', CH + 'px');
    railEl.style.setProperty('--cd', D + 'px');
    // 유광 바닥 반사 (가운데 케이스 translateZ(40) 기준)
    const k = 900 / (900 - 40);
    const rw = C * k, rh = CH * k;
    reflEl.style.left = (SHELF.cx - rw / 2) + 'px';
    reflEl.style.top = SHELF.baselineY + 'px';
    reflEl.style.width = rw + 'px';
    reflEl.style.height = Math.round(rh * 0.38) + 'px';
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
    const lab = labelOf(t), sp = spineOf(t);
    slot.face.innerHTML = coverSVG(t, { progress: t.shelfProgress == null ? 0.2 : t.shelfProgress });
    const spHTML = spineHTML(idx, lab);
    slot.spineL.innerHTML = spHTML; slot.spineR.innerHTML = spHTML;
    slot.el.style.setProperty('--spine', sp.bg);
    slot.el.style.setProperty('--spine-ink', sp.ink);
    slot.el.dataset.idx = String(idx);
  }

  function updateShelf(force) {
    if (!force && Math.abs(SHELF.pos - SHELF.lastPos) < 0.0004 && Math.abs(SHELF.lift - SHELF.lastLift) < 0.04) return;
    SHELF.lastPos = SHELF.pos; SHELF.lastLift = SHELF.lift;
    const n = state.tracks.length; if (!n) return;
    const base = Math.round(SHELF.pos);
    const { C, H, cx, baselineY } = SHELF;
    const step1 = C * 0.94, stepN = C * 0.60;
    for (const slot of SHELF.pool) {
      const i = base + slot.k;
      if (i < 0 || i >= n) { slot.el.style.display = 'none'; continue; }
      slot.el.style.display = '';
      if (slot.idx !== i) bindSlot(slot, i);
      const d = i - SHELF.pos;
      const ad = Math.abs(d), sgn = d < 0 ? -1 : 1;
      if (ad > 3.3) { slot.el.style.visibility = 'hidden'; continue; }
      if (slot.el.style.visibility === 'hidden') slot.el.style.visibility = '';
      const ax = ad <= 1 ? ad * step1 : step1 + (ad - 1) * stepN;
      const x = sgn * ax;
      let rot = -d * 58;
      if (ad > 1) rot += -sgn * Math.min(1.2, ad - 1) * 10;
      let sc = 1 - 0.02 * Math.min(ad, 2.5);
      let z = ad <= 0.02 ? 40 : -40 * Math.min(ad, 2.6);
      let y = 0;
      if (ad < 0.5) {
        const kk = 1 - ad * 2;
        y += SHELF.lift * kk;
        z += Math.abs(SHELF.lift) * 0.22 * kk;
        sc *= 1 + Math.abs(SHELF.lift) * 0.0008 * kk;
      }
      slot.el.style.transform = `translate3d(${(cx - C / 2 + x).toFixed(2)}px, ${(baselineY - H + y).toFixed(2)}px, ${z.toFixed(2)}px) rotateY(${rot.toFixed(2)}deg) scale(${sc.toFixed(4)})`;
      const dim = clamp(ad * 0.20, 0, 0.44);
      if (slot.dim !== dim) { slot.dim = dim; slot.shade.style.setProperty('--dim', dim.toFixed(3)); }
    }
    const ci = clamp(base, 0, n - 1);
    if (ci !== SHELF.base || force) {
      SHELF.base = ci;
      updateShelfUI();
    }
    const frac = Math.abs(SHELF.pos - Math.round(SHELF.pos));
    reflEl.style.opacity = String(clamp(0.26 * (1 - frac * 1.05) * (1 - Math.min(1, Math.abs(SHELF.lift) / 150)), 0.03, 0.26));
  }

  function updateShelfUI() {
    const n = state.tracks.length; if (!n) return;
    const ci = clamp(Math.round(SHELF.pos), 0, n - 1);
    const t = state.tracks[ci]; if (!t) return;
    const lab = labelOf(t);
    $('#shelf-title').textContent = lab.title;
    $('#shelf-artist').textContent = '알 수 없는 아티스트';
    $('#pager-num').textContent = pad2(ci + 1) + ' / ' + pad2(n);
    if (SHELF.reflIdx !== ci) {
      SHELF.reflIdx = ci;
      reflArtEl.innerHTML = coverSVG(t, { progress: t.shelfProgress == null ? 0.2 : t.shelfProgress });
    }
    if (state.settingsOpen) renderEditor(true);
  }

  function stepShelf(dt) {
    const n = state.tracks.length; if (!n) return;
    if (!SHELF.dragging) {
      // 감쇠 스프링(임계 감쇠) — 손을 뗄 때의 속도를 그대로 이어받아 끊김 없이 중앙으로 안착한다
      const diff = SHELF.target - SHELF.pos;
      if (Math.abs(diff) > 0.0004 || Math.abs(SHELF.vel) > 0.004) {
        const K = 150, C = 2 * Math.sqrt(K);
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

  // ──────────────────────────── 선반 제스처 (가로 스크롤 · 위/아래로 끌어 삽입 · 탭) ────────────────────────────
  let shDrag = null;
  function onStageDown(e) {
    if (state.phase !== 'idle') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const caseEl = e.target.closest ? e.target.closest('.case') : null;
    shDrag = {
      pid: e.pointerId, x0: e.clientX, y0: e.clientY, lx: e.clientX, ly: e.clientY, lt: performance.now(),
      mode: null, pos0: SHELF.pos, velPx: 0, velPy: 0, lift0: SHELF.lift,
      idx: caseEl && caseEl.dataset.idx != null ? Number(caseEl.dataset.idx) : null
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
      } else if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx) * 1.1) {
        const center = clamp(Math.round(SHELF.pos), 0, state.tracks.length - 1);
        if (d.idx === center) {
          d.mode = dy < 0 ? 'lift' : 'drop'; SHELF.liftActive = true;
          try { stageEl.setPointerCapture(e.pointerId); } catch (err) {}
          sfx.unlock(); sfx.click(0.32); vib(6);
        } else { shDrag = null; return false; }
      } else return false;
    }
    if (e.cancelable) e.preventDefault();
    const now = performance.now();
    const dt = Math.max(1, now - d.lt);
    if (d.mode === 'scroll') {
      const unit = SHELF.C * 0.94;
      const maxI = state.tracks.length - 1;
      let np = d.pos0 - dx / unit;
      if (np < 0) np = np * 0.25;
      if (np > maxI) np = maxI + (np - maxI) * 0.25;
      SHELF.pos = np; SHELF.target = np;
      d.velPx = d.velPx * 0.6 + ((e.clientX - d.lx) * 1000 / dt) * 0.4;
      SHELF.vel = clamp(-d.velPx / unit, -5, 5);
    } else if (d.mode === 'lift' || d.mode === 'drop') {
      const maxUp = SHELF.stageH * 0.42, maxDown = SHELF.stageH * 0.56;
      SHELF.lift = clamp(d.lift0 + dy, -maxUp, maxDown);
      d.velPy = d.velPy * 0.55 + ((e.clientY - d.ly) * 1000 / dt) * 0.45;
    }
    d.lx = e.clientX; d.ly = e.clientY; d.lt = now;
    return true;
  }
  function onStageUp(e) {
    if (!shDrag || e.pointerId !== shDrag.pid) return;
    const d = shDrag; shDrag = null;
    const maxI = Math.max(0, state.tracks.length - 1);
    if (!d.mode) {
      // 톡 탭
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
      const unit = SHELF.C * 0.94;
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
      const trig = Math.max(42, SHELF.stageH * 0.17);
      if (!state.deck.loaded && (moved > trig || (Math.abs(d.velPy) > 480 && moved > 22))) {
        insertSequence(clamp(Math.round(SHELF.pos), 0, maxI));
      } else if (state.deck.loaded) {
        SHELF.lift = 0; SFXBOUNCE();
      }
    }
  }
  function SFXBOUNCE() { sfx.unlock(); sfx.click(0.25); }
  function onCenterTap() {
    if (state.phase !== 'idle') return;
    const ci = clamp(Math.round(SHELF.pos), 0, state.tracks.length - 1);
    if (!state.deck.loaded) {
      sfx.unlock();
      insertSequence(ci);
    } else if (state.deck.idx === ci) {
      togglePlay();
    } else {
      sfx.unlock(); sfx.click(0.3);
    }
  }

  // ──────────────────────────── 덱 : 레이아웃 · 문 · 테이프 ────────────────────────────
  function layoutDeck() {
    const W = bayEl.clientWidth, H = bayEl.clientHeight;
    if (!W || !H) return;
    const mechH = Math.round(Math.max(44, Math.min(H * 0.20, 76)));
    const tw = Math.round(W * 0.94);
    const th = Math.round(tw / 2.05);
    const left = Math.round((W - tw) / 2);
    const top = Math.round(clamp((H - mechH - th) * 0.46, 4, H));
    bayTape.style.width = tw + 'px';
    bayTape.style.height = th + 'px';
    bayTape.style.left = left + 'px';
    bayTape.style.top = top + 'px';
    // 문(-28deg)이 열렸을 때 윗테두리가 베이 높이의 약 15% 지점에 앉도록 시점 거리를 베이 높이에 비례시킨다(390px에서 760px)
    bayEl.style.perspective = Math.round(H * 2.1) + 'px';
    bayEl.style.setProperty('--hub-l', (left + tw * 0.285).toFixed(1) + 'px');
    bayEl.style.setProperty('--hub-r', (left + tw * 0.695).toFixed(1) + 'px');
    bayEl.style.setProperty('--hub-y', (top + th * 0.508).toFixed(1) + 'px');
    bayEl.style.setProperty('--hub-d', Math.round(tw * 0.105) + 'px');
    bayEl.style.setProperty('--mech-h', mechH + 'px');
  }

  // 유리문은 사라지지 않는다 — 아래 경첩을 축으로 앞으로 살짝 젖혀진 채(-28deg) 유리 반사와 함께 남아 있고,
  // 닫힐 때는 한 번만 살짝 눌리며(1.6deg) 철컥 돌아와 0deg에 멈춘다.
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
      { transform: 'rotateX(1.6deg)', opacity: 1, offset: .72, easing: 'cubic-bezier(.3,0,.3,1)' },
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
    const p = progress == null ? 0 : clamp(progress, 0, 1);
    bayTape.innerHTML = landscapeSVG(t, { progress: p });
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
    else if (dk.status === 'ff') { spin = true; mult = 11; sign = -1; }
    else if (dk.status === 'rw') { spin = true; mult = 11; sign = 1; }
    if (spin) {
      dk.angleL = (dk.angleL + sign * mult * (7000 / Math.max(30, rL)) * dt) % 360;
      dk.angleR = (dk.angleR + sign * mult * (7000 / Math.max(30, rR)) * dt) % 360;
      if (b.reelL) b.reelL.style.transform = `rotate(${dk.angleL.toFixed(2)}deg)`;
      if (b.reelR) b.reelR.style.transform = `rotate(${dk.angleR.toFixed(2)}deg)`;
    }
  }

  // ──────────────────────────── 덱 : 재생 상태 ────────────────────────────
  const DEMO_RATE = 2.0; // 연출 확인용 데모 시계 배속
  const WIND_RATE = 18;
  let windCtx = null;

  function updateButtons() {
    const dk = state.deck;
    const playing = dk.loaded && dk.status === 'playing';
    btnPlay.classList.toggle('is-playing', playing);
    btnPlay.setAttribute('aria-label', playing ? '일시정지' : '재생');
    btnRew.classList.toggle('is-on', dk.loaded && dk.status === 'rw');
    btnFf.classList.toggle('is-on', dk.loaded && dk.status === 'ff');
  }

  function beginPlay(reset) {
    const dk = state.deck; if (!dk.loaded) return;
    if (reset) { dk.position = 0; dk.angleL = 0; dk.angleR = 0; }
    dk.status = 'playing';
    sfx.setMotor(true);
    updateButtons();
  }
  function pausePlayback() {
    const dk = state.deck;
    if (dk.status !== 'playing') return;
    dk.status = 'paused';
    sfx.setMotor(false);
    updateButtons();
  }
  function stopPlayback() {
    const dk = state.deck;
    if (!dk.loaded) return;
    if (windCtx) { windCtx = null; sfx.windStop(true); }
    dk.status = 'stopped'; dk.position = 0; dk.angleL = 0; dk.angleR = 0;
    sfx.setMotor(false);
    if (dk.els) {
      if (dk.els.reelL) dk.els.reelL.style.transform = 'rotate(0deg)';
      if (dk.els.reelR) dk.els.reelR.style.transform = 'rotate(0deg)';
    }
    updateButtons();
  }
  function onEnded() {
    const dk = state.deck;
    dk.status = 'ended';
    sfx.setMotor(false);
    sfx.click(0.9);
    updateButtons();
  }
  function togglePlay() {
    if (state.phase !== 'idle') return;
    sfx.unlock(); sfx.click(0.85);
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
    if (state.phase !== 'idle' || !state.deck.loaded) return;
    if (windCtx) endWindToPause();
    const dk = state.deck;
    const prev = (dk.status === 'playing') ? 'playing' : 'paused';
    windCtx = { dir, p0: dk.position, t0: performance.now(), prev };
    dk.status = dir;
    sfx.setMotor(false);
    sfx.windStart(dir);
    updateButtons();
  }
  function endWindEdge() {
    if (!windCtx) return;
    windCtx = null; sfx.windStop(); sfx.click(0.9);
    state.deck.status = 'paused'; sfx.setMotor(false); updateButtons();
  }
  function endWindToPause() {
    if (!windCtx) return;
    windCtx = null; sfx.windStop();
    state.deck.status = 'paused'; sfx.setMotor(false); updateButtons();
  }
  function endWind() {
    if (!windCtx) return;
    const w = windCtx, dk = state.deck;
    const elapsed = performance.now() - w.t0;
    const dur = dk.duration || 0;
    const quick = elapsed < 190;
    if (quick) dk.position = clamp(w.p0 + (w.dir === 'ff' ? 5000 : -5000), 0, dur || w.p0);
    windCtx = null;
    sfx.windStop();
    if (quick) sfx.click(0.6);
    const canResume = (w.prev === 'playing') && (dur === 0 || dk.position < dur - 6);
    dk.status = canResume ? 'playing' : 'paused';
    sfx.setMotor(canResume);
    updateButtons();
  }

  function tickDeck(now, dt) {
    const dk = state.deck;
    if (!dk.loaded) return;
    if (windCtx) {
      const dir = windCtx.dir === 'ff' ? 1 : -1;
      const dur = dk.duration || 0;
      const np = clamp(windCtx.p0 + dir * (now - windCtx.t0) * WIND_RATE, 0, dur);
      dk.position = np;
      if ((dir > 0 && np >= dur) || (dir < 0 && np <= 0)) { endWindEdge(); return; }
      return;
    }
    if (dk.status === 'playing') {
      const dur = dk.duration || 0;
      dk.position += dt * 1000 * DEMO_RATE;
      if (dur > 0 && dk.position >= dur) { dk.position = dur; onEnded(); }
    }
  }

  // ──────────────────────────── 삽입 시퀀스 (작은 가로 테이프 → 문 열림 → 쏙 → 철컥) ────────────────────────────
  function flyCard(track, progress, rect) {
    const card = document.createElement('div');
    card.className = 'fly-card';
    card.innerHTML = landscapeSVG(track, { progress });
    card.style.left = rect.left + 'px'; card.style.top = rect.top + 'px';
    card.style.width = rect.width + 'px'; card.style.height = rect.height + 'px';
    return card;
  }

  async function insertSequence(idx, opts) {
    opts = opts || {};
    if (state.phase !== 'idle' || state.deck.loaded) return;
    const track = state.tracks[idx]; if (!track) return;
    state.phase = 'inserting';
    const dk = state.deck;
    dk.loaded = true; dk.idx = idx; dk.status = 'stopped';
    dk.position = 0; dk.angleL = 0; dk.angleR = 0;
    dk.duration = track.durationMs || 0;
    dk.seed = track.seed || 2;
    setDeckContent(idx, 0);
    bayTape.classList.remove('is-in');

    // 선반 들림 초기화
    SHELF.lift = 0; SHELF.liftActive = false; SHELF.lastPos = -999;
    updateShelf(true);
    updateShelfUI();

    // 가로 테이프가 선반 아래(발치)에서 큼직하게 나타나 덱 위에서 수직으로 내려와 안착한다
    const toRect = bayTape.getBoundingClientRect();
    const dropDist = Math.round(Math.min(260, toRect.top * 0.58));
    const sc0 = 1.1;

    flyEl.innerHTML = '';
    const card = flyCard(track, 0, { left: toRect.left, top: toRect.top, width: toRect.width, height: toRect.height });
    flyEl.appendChild(card);

    sfx.unlock(); vib(10);
    sfx.doorOpen();
    openDoor();
    await wait(70);
    sfx.paperSlide();
    // 위에서 부드럽게 감속해 내려와, 슬롯에 3px만 살짝 눌렸다가 반듯하게 안착한다(1회 서스펜션).
    // fly-card와 bay-tape는 같은 크기·그림자·좌표라 전환 순간 0px 오차로 이어진다.
    const a = card.animate([
      { transform: `translate3d(0, ${-dropDist}px, 0) scale(${sc0})`, opacity: 0, offset: 0, easing: 'cubic-bezier(.16,.72,.28,1)' },
      { transform: `translate3d(0, ${(-dropDist * 0.80).toFixed(1)}px, 0) scale(${(sc0 * .975).toFixed(3)})`, opacity: 1, offset: .12, easing: 'cubic-bezier(.3,.08,.3,1)' },
      { transform: 'translate3d(0, 3px, 0) scale(.997)', opacity: 1, offset: .74, easing: 'cubic-bezier(.3,0,.3,1)' },
      { transform: 'translate3d(0, 0px, 0) scale(1)', opacity: 1, offset: 1 }
    ], { duration: 620, fill: 'forwards' });
    await finished(a);

    flyEl.innerHTML = '';
    bayTape.classList.add('is-in');
    sfx.clunk(); vib(16);
    await wait(90);

    closeDoor();
    setTimeout(() => { sfx.doorClose(); vib(8); }, 280);
    await wait(430);

    state.phase = 'idle';
    updateButtons();
    if (opts.autoplay) beginPlay(true);
  }

  // ──────────────────────────── 꺼내기 시퀀스 ────────────────────────────
  async function ejectSequence() {
    if (state.phase !== 'idle' || !state.deck.loaded) return;
    state.phase = 'ejecting';
    const dk = state.deck;
    if (windCtx) { windCtx = null; sfx.windStop(true); }
    dk.status = 'stopped'; dk.position = 0;
    sfx.setMotor(false); updateButtons();
    sfx.unlock(); sfx.eject(); vib(10);
    openDoor();
    await wait(190);

    const toRect = bayTape.getBoundingClientRect();
    const track = state.tracks[dk.idx];
    const stageRect = stageEl.getBoundingClientRect();
    const endW = Math.max(58, Math.min(SHELF.C * 0.8, 104));
    const endH = endW / 2.05;
    const tx = stageRect.left + stageRect.width / 2 - endW / 2;
    const ty = stageRect.top + SHELF.baselineY - endH * 0.92;
    const dxc = (tx + endW / 2) - (toRect.left + toRect.width / 2);
    const dyc = (ty + endH / 2) - (toRect.top + toRect.height / 2);
    const sc = endW / toRect.width;

    flyEl.innerHTML = '';
    if (track) {
      const card = flyCard(track, 0, { left: toRect.left, top: toRect.top, width: toRect.width, height: toRect.height });
      flyEl.appendChild(card);
      bayTape.classList.remove('is-in');
      sfx.paperSlide();
      // 열린 문 위로 16px 선행 리프트 후, 부드러운 호를 그리며 선반 중앙 크기로 줄어들어 흡수된다.
      const a = card.animate([
        { transform: 'translate3d(0px, 0px, 0) scale(1)', opacity: 1, offset: 0, easing: 'cubic-bezier(.32,0,.2,1)' },
        { transform: `translate3d(${(dxc * .06).toFixed(1)}px, ${(dyc * .06 - 16).toFixed(1)}px, 0) scale(1.03)`, opacity: 1, offset: .2, easing: 'cubic-bezier(.32,0,.2,1)' },
        { transform: `translate3d(${(dxc * .8).toFixed(1)}px, ${(dyc * .8 - 10).toFixed(1)}px, 0) scale(${(sc + (1 - sc) * .22).toFixed(3)})`, opacity: 1, offset: .68, easing: 'cubic-bezier(.25,.1,.25,1)' },
        { transform: `translate3d(${dxc.toFixed(1)}px, ${dyc.toFixed(1)}px, 0) scale(${sc.toFixed(3)})`, opacity: 1, offset: .9, easing: 'cubic-bezier(.4,0,.6,1)' },
        { transform: `translate3d(${dxc.toFixed(1)}px, ${(dyc - 3).toFixed(1)}px, 0) scale(${(sc * .82).toFixed(3)})`, opacity: 0, offset: 1 }
      ], { duration: 640, fill: 'forwards' });
      setTimeout(() => { closeDoor(); setTimeout(() => sfx.doorClose(), 280); }, 300);
      await finished(a);
      flyEl.innerHTML = '';
    } else {
      closeDoor();
      await wait(420);
    }

    sfx.clunk(); vib(12);
    await wait(180);

    bayTape.innerHTML = ''; bayTape.classList.remove('is-in');
    dk.els = null; dk.loaded = false; dk.status = 'stopped'; dk.position = 0;
    state.phase = 'idle';
    updateButtons();
  }

  // ──────────────────────────── 재생 중 선반에서 다른 곡 고르기 → 덱 라벨 전환 ────────────────────────────
  function maybeSyncDeck() {
    if (!state.deck.loaded || state.phase !== 'idle' || SHELF.dragging) return;
    const ci = clamp(Math.round(SHELF.pos), 0, state.tracks.length - 1);
    if (Math.abs(SHELF.pos - ci) > 0.02) return;
    if (state.deck.idx === ci) return;
    switchDeckTrack(ci);
  }
  function switchDeckTrack(idx) {
    if (!state.deck.loaded || state.phase !== 'idle' || idx === state.deck.idx) return;
    const t = state.tracks[idx]; if (!t) return;
    state.phase = 'switching';
    if (windCtx) { windCtx = null; sfx.windStop(true); }
    const dk = state.deck;
    dk.idx = idx;
    dk.position = 0; dk.angleL = 0; dk.angleR = 0;
    dk.duration = t.durationMs || 0;
    dk.seed = t.seed || 2;
    setDeckContent(idx, 0);
    bayTape.classList.add('is-in');
    try {
      bayTape.animate([
        { opacity: 0.15, transform: 'translateY(3px) scale(.994)' },
        { opacity: 1, transform: 'translateY(0) scale(1)' }
      ], { duration: 240, easing: 'cubic-bezier(.22,.61,.36,1)' });
    } catch (e) {}
    sfx.unlock(); sfx.click(0.26);
    setTimeout(() => { if (state.phase === 'switching') { state.phase = 'idle'; maybeSyncDeck(); } updateButtons(); }, 250);
    updateButtons();
  }

  // ──────────────────────────── 덱 창 스와이프 → 꺼내기 ────────────────────────────
  let bayDrag = null;
  function onBayDown(e) {
    if (state.phase !== 'idle' || !state.deck.loaded) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    bayDrag = { pid: e.pointerId, x0: e.clientX, y0: e.clientY, active: false, dy: 0, ly: e.clientY, lt: performance.now(), vel: 0 };
  }
  function onBayMove(e) {
    if (!bayDrag || e.pointerId !== bayDrag.pid) return false;
    const d = bayDrag;
    const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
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
    const d = bayDrag; bayDrag = null;
    if (!d.active) return;
    if (Math.abs(d.dy) > 34 || (Math.abs(d.vel) > 400 && Math.abs(d.dy) > 12)) ejectSequence();
  }

  // ──────────────────────────── 설정 시트 · 라벨 편집 ────────────────────────────
  function renderEditor(skipInput) {
    const ci = clamp(Math.round(SHELF.pos), 0, state.tracks.length - 1);
    const t = state.tracks[ci]; if (!t) return;
    const lab = labelOf(t);
    const prev = $('#set-preview');
    if (prev) prev.innerHTML = landscapeSVG(t, { progress: 0.18 });
    if (!skipInput && labelInputEl) labelInputEl.value = lab.title;
    $$('.swatch').forEach(b => b.classList.toggle('is-sel', b.dataset.color === lab.color));
  }
  function openSettings(focusInput) {
    if (!modalEl.hidden) closeCase();
    state.settingsOpen = true;
    renderEditor(false);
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
    const idx = state.tracks.findIndex(x => x.id === id); if (idx < 0) return;
    const t = state.tracks[idx];
    const lab = labelOf(t), sp = spineOf(t);
    for (const slot of SHELF.pool) {
      if (slot.idx !== idx) continue;
      const p = t.shelfProgress == null ? 0.2 : t.shelfProgress;
      slot.face.innerHTML = coverSVG(t, { progress: p });
      const spHTML = spineHTML(idx, lab);
      slot.spineL.innerHTML = spHTML; slot.spineR.innerHTML = spHTML;
      slot.el.style.setProperty('--spine', sp.bg);
      slot.el.style.setProperty('--spine-ink', sp.ink);
    }
    if (SHELF.reflIdx === idx) reflArtEl.innerHTML = coverSVG(t, { progress: t.shelfProgress == null ? 0.2 : t.shelfProgress });
    if (state.deck.loaded && state.deck.idx === idx) {
      const p = state.deck.duration ? clamp(state.deck.position / state.deck.duration, 0, 1) : 0;
      setDeckContent(idx, p);
      bayTape.classList.add('is-in');
    }
    if (state.modalId === id) {
      $('#modal-track-title').textContent = '케이스 · ' + lab.title;
      $('#jewel-lid-front').innerHTML = coverSVG(t, { progress: t.shelfProgress == null ? 0.2 : t.shelfProgress });
      $('#jewel-tray').innerHTML = coverSVG(t, { progress: t.shelfProgress == null ? 0.2 : t.shelfProgress });
    }
    updateShelfUI();
    if (state.settingsOpen) renderEditor(true);
  }

  // ──────────────────────────── 케이스 열기 모달 ────────────────────────────
  let modalCloseTimer = null;
  function openCase(idx) {
    const t = state.tracks[idx]; if (!t) return;
    if (state.settingsOpen) closeSettings();
    if (modalCloseTimer) { clearTimeout(modalCloseTimer); modalCloseTimer = null; }
    state.modalId = t.id;
    const lab = labelOf(t);
    const p = t.shelfProgress == null ? 0.2 : t.shelfProgress;
    $('#modal-track-title').textContent = '케이스 · ' + lab.title;
    $('#jewel-lid-front').innerHTML = coverSVG(t, { progress: p });
    $('#jewel-tray').innerHTML = coverSVG(t, { progress: p });
    modalEl.hidden = false;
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
    state.modalId = null;
    if (modalCloseTimer) clearTimeout(modalCloseTimer);
    modalCloseTimer = setTimeout(() => { modalEl.hidden = true; modalCloseTimer = null; }, 340);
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

  // ──────────────────────────── 버튼 바인딩 ────────────────────────────
  function bindHoldButton(btn, dir) {
    let active = false;
    const down = e => {
      if (active || state.phase !== 'idle' || !state.deck.loaded) return;
      e.preventDefault();
      active = true;
      try { btn.setPointerCapture(e.pointerId); } catch (err) {}
      btn.classList.add('is-down');
      sfx.unlock(); sfx.click(0.7);
      startWind(dir);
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
      if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && !active) {
        e.preventDefault(); active = true; btn.classList.add('is-down'); sfx.unlock(); sfx.click(0.7); startWind(dir);
      }
    });
    btn.addEventListener('keyup', e => {
      if ((e.key === ' ' || e.key === 'Enter') && active) { active = false; btn.classList.remove('is-down'); if (windCtx) endWind(); }
    });
  }

  function bindEvents() {
    document.addEventListener('pointerdown', () => sfx.unlock(), { capture: true, passive: true });
    document.addEventListener('click', () => sfx.unlock(), { capture: true, passive: true });

    // 선반
    stageEl.addEventListener('pointerdown', onStageDown);
    // 덱 창
    bayEl.addEventListener('pointerdown', onBayDown);
    // 전역 이동/해제
    window.addEventListener('pointermove', e => {
      if (onStageMove(e)) return;
      if (onBayMove(e)) return;
    }, { passive: false });
    window.addEventListener('pointerup', e => {
      onStageUp(e);
      onBayUp(e);
    });
    window.addEventListener('pointercancel', e => {
      if (shDrag && e.pointerId === shDrag.pid) {
        const d = shDrag; shDrag = null;
        if (d.mode === 'scroll') { SHELF.dragging = false; SHELF.vel = 0; SHELF.target = clamp(Math.round(SHELF.pos), 0, state.tracks.length - 1); }
        if (d.mode === 'lift' || d.mode === 'drop') SHELF.liftActive = false;
      }
      if (bayDrag && e.pointerId === bayDrag.pid) bayDrag = null;
    });

    // 선반 하단 도구
    $('#pager-prev').addEventListener('click', () => {
      sfx.unlock(); sfx.click(0.4);
      SHELF.target = clamp(Math.round(SHELF.pos) - 1, 0, Math.max(0, state.tracks.length - 1));
    });
    $('#pager-next').addEventListener('click', () => {
      sfx.unlock(); sfx.click(0.4);
      SHELF.target = clamp(Math.round(SHELF.pos) + 1, 0, Math.max(0, state.tracks.length - 1));
    });
    $('#btn-more').addEventListener('click', () => openSettings(true));
    $('#btn-settings').addEventListener('click', () => openSettings(false));

    // 설정 시트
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
      saveLabels();
      refreshTrackLabel(t.id);
    });
    $('#swatches').addEventListener('click', e => {
      const sw = e.target.closest('.swatch'); if (!sw) return;
      const ci = clamp(Math.round(SHELF.pos), 0, state.tracks.length - 1);
      const t = state.tracks[ci]; if (!t) return;
      const cur = labelStore[t.id] || {};
      labelStore[t.id] = Object.assign({}, cur, { color: sw.dataset.color });
      saveLabels();
      $$('.swatch').forEach(b => b.classList.toggle('is-sel', b === sw));
      refreshTrackLabel(t.id);
      sfx.unlock(); sfx.click(0.5);
    });

    // 케이스 모달
    $('#modal-close').addEventListener('click', closeCase);
    modalEl.addEventListener('click', e => { if (e.target && e.target.dataset && e.target.dataset.close) closeCase(); });

    // 전송 버튼
    btnPlay.addEventListener('click', togglePlay);
    btnStop.addEventListener('click', () => {
      if (state.phase !== 'idle' || !state.deck.loaded) return;
      sfx.unlock(); sfx.click(0.85);
      stopPlayback();
    });
    bindHoldButton(btnRew, 'rw');
    bindHoldButton(btnFf, 'ff');
    btnEject.addEventListener('click', () => {
      if (state.phase !== 'idle' || !state.deck.loaded) return;
      sfx.unlock();
      ejectSequence();
    });

    // 키보드
    document.addEventListener('keydown', e => {
      if (!modalEl.hidden) { if (e.key === 'Escape') closeCase(); return; }
      if (state.settingsOpen) { if (e.key === 'Escape') closeSettings(); return; }
      if (e.target && e.target.tagName === 'INPUT') return;
      const maxI = state.tracks.length - 1;
      if (e.key === 'ArrowLeft' && state.phase === 'idle') SHELF.target = clamp(Math.round(SHELF.pos) - 1, 0, maxI);
      if (e.key === 'ArrowRight' && state.phase === 'idle') SHELF.target = clamp(Math.round(SHELF.pos) + 1, 0, maxI);
      if (e.key === ' ' && state.phase === 'idle') { e.preventDefault(); togglePlay(); }
      if ((e.key === 'Escape' || e.key === 'Backspace') && state.phase === 'idle' && state.deck.loaded) { e.preventDefault(); ejectSequence(); }
    });

    window.addEventListener('resize', () => { readShelfMetrics(); layoutDeck(); SHELF.lastPos = -999; updateShelf(true); });
    if (window.ResizeObserver) {
      try { new ResizeObserver(() => layoutDeck()).observe(bayEl); } catch (e) {}
    }
  }

  // ──────────────────────────── 네이티브 모드 (다음 차 재개용 · 계약 유지) ────────────────────────────
  function applyNativeTracks(arr) {
    if (!Array.isArray(arr) || !arr.length) return;
    const tracks = arr.slice(0, 300).map((x, i) => ({
      id: String(x.id),
      title: String(x.title || '제목 없음'),
      artist: (x.artist && x.artist !== '<unknown>') ? String(x.artist) : '알 수 없는 아티스트',
      album: x.album ? String(x.album) : '',
      durationMs: Number(x.duration) || 0,
      color: 'coral',
      spine: SPINE_CYCLE[i % SPINE_CYCLE.length],
      spineInk: (i % SPINE_CYCLE.length === 1 || i % SPINE_CYCLE.length === 7) ? '#231f14' : '#f3ece4',
      native: true,
      shelfProgress: 0.16 + ((i * 37) % 60) / 100
    }));
    state.tracks = tracks;
    SHELF.pos = 0; SHELF.target = 0; SHELF.vel = 0; SHELF.base = -1; SHELF.reflIdx = -1; SHELF.lastPos = -999;
    const banner = $('#native-banner'); if (banner) banner.hidden = true;
    updateShelf(true);
  }
  function onNativeState(o) {
    if (!o || !state.native) return;
    const dk = state.deck;
    if (!dk.loaded) return;
    const cur = state.tracks[dk.idx]; if (!cur) return;
    if (o.trackId && String(o.trackId) !== cur.id) return;
    if (windCtx) return;
    const s = String(o.status || '');
    if (typeof o.duration === 'number' && o.duration > 0) dk.duration = o.duration;
    if (typeof o.position === 'number' && s !== 'stopped') dk.position = clamp(o.position, 0, dk.duration || o.position);
    if (s === 'playing' || s === 'buffering') dk.status = 'playing';
    else if (s === 'paused') { if (dk.status !== 'paused') dk.status = 'paused'; }
    else if (s === 'ended') { dk.status = 'ended'; dk.position = dk.duration; }
    else if (s === 'stopped') { dk.status = 'stopped'; dk.position = 0; }
    updateButtons();
  }
  let nativeTimer = null;
  function startNativePolling() {
    if (nativeTimer) return;
    nativeTimer = setInterval(() => {
      if (!state.native || !nativePlayer) return;
      const dk = state.deck;
      const cur = state.tracks[dk.idx];
      if (!dk.loaded || !cur || !cur.native) return;
      if (windCtx || dk.status !== 'playing') return;
      try {
        const pos = Number(nativePlayer.getPosition()) || 0;
        const dur = Number(nativePlayer.getDuration()) || 0;
        if (dur > 0) dk.duration = dur;
        dk.position = clamp(pos, 0, dk.duration || pos);
      } catch (e) {}
    }, 220);
  }

  // ──────────────────────────── 프레임 루프 ────────────────────────────
  let lastTs = 0;
  function frame(now) {
    const dt = Math.min(0.05, lastTs ? (now - lastTs) / 1000 : 0.016);
    lastTs = now;
    stepShelf(dt);
    tickDeck(now, dt);
    updateReels(dt);
    requestAnimationFrame(frame);
  }

  function loadDemoTracks() {
    state.tracks = DEMO_TRACKS.map(t => Object.assign({ demo: true }, t));
    SHELF.pos = 0; SHELF.target = 0; SHELF.vel = 0; SHELF.base = -1; SHELF.reflIdx = -1; SHELF.lastPos = -999;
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
    renderSwatches();
    buildPool();
    bindEvents();
    loadDemoTracks();
    readShelfMetrics();
    layoutDeck();
    updateShelf(true);
    updateButtons();

    if (state.native && FEATURES.audio) {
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

  window.__TD__ = {
    state, SHELF, FEATURES, PALETTE, DEMO_TRACKS,
    insertSequence, ejectSequence, switchDeckTrack, selectShelf, onCenterTap,
    togglePlay, beginPlay, pausePlayback, stopPlayback, startWind, endWind,
    setDeckContent, openSettings, closeSettings, openCase, closeCase, updateShelf, renderEditor
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

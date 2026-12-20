/* ═══════════════════════════════════════════════════════════════════
   테이프 다이어리 — 화면·애니메이션·사운드 (빌드 도구 없이 단독 동작)
   · 브라우저: 데모 모드 (무음 테이프 6개 + 파일 선택기로 고른 실제 음원)
   · 안드로이드 WebView: window.NativePlayer 브리지가 있으면 네이티브 재생
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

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
  const escAttr = s => String(s == null ? '' : s).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  const fitTitle = (s, n) => {
    s = String(s == null ? '' : s).trim() || '제목 없음';
    n = n || 15;
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  };
  const vib = ms => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} };

  // ──────────────────────────── 라벨 색 팔레트 ────────────────────────────
  const PALETTE = {
    cream:    { name: '크림',     body: '#efe2c4', bodyDark: '#c9b48e', label: '#fbf3df', labelDark: '#e5d4b0', ink: '#3a2b1f' },
    coral:    { name: '코랄',     body: '#ec866b', bodyDark: '#c25b45', label: '#fbe3d8', labelDark: '#f2c1ad', ink: '#4a241b' },
    mustard:  { name: '머스터드', body: '#e8b850', bodyDark: '#bd8a2c', label: '#fdf0c8', labelDark: '#f1db96', ink: '#45320e' },
    teal:     { name: '틸',       body: '#3fa79f', bodyDark: '#237a74', label: '#d9f2ee', labelDark: '#b1e0d9', ink: '#123c39' },
    lavender: { name: '라벤더',   body: '#b09ad8', bodyDark: '#846db0', label: '#efe7fb', labelDark: '#d8c9f2', ink: '#32254a' },
    mint:     { name: '민트',     body: '#9bd3a9', bodyDark: '#6ba87b', label: '#e3f6e7', labelDark: '#c3e8cc', ink: '#1e3d27' },
    sky:      { name: '스카이',   body: '#79b2e3', bodyDark: '#4b88bf', label: '#e2f1fd', labelDark: '#bcdaf6', ink: '#1a3550' },
    wine:     { name: '와인',     body: '#9a4a55', bodyDark: '#71303a', label: '#f3d9dc', labelDark: '#e2b1b7', ink: '#3a161b' }
  };
  const PALETTE_KEYS = Object.keys(PALETTE);

  // ──────────────────────────── 데모 테이프 ────────────────────────────
  const DEMO_TRACKS = [
    { id: 'demo-1', title: '여름밤 라디오',   artist: '아날로그 스테레오', durationMs: 222000, color: 'coral',    shelfProgress: 0.22, seed: 1.3 },
    { id: 'demo-2', title: '골목길 오후',     artist: '테이프 다이어리',   durationMs: 178000, color: 'mustard',  shelfProgress: 0.42, seed: 2.7 },
    { id: 'demo-3', title: '별빛 드라이브',   artist: '88.7 FM',           durationMs: 256000, color: 'teal',     shelfProgress: 0.15, seed: 4.1 },
    { id: 'demo-4', title: '창문가의 노래',   artist: '느린 오후',         durationMs: 185000, color: 'lavender', shelfProgress: 0.58, seed: 5.6 },
    { id: 'demo-5', title: '비 오는 날의 재즈', artist: '빗소리 클럽',     durationMs: 268000, color: 'sky',      shelfProgress: 0.32, seed: 7.2 },
    { id: 'demo-6', title: '첫눈 오는 날',    artist: '겨울 산책',         durationMs: 201000, color: 'mint',     shelfProgress: 0.70, seed: 8.9 }
  ];

  // ──────────────────────────── 저장소 (라벨) ────────────────────────────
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
    screen: 'list',
    current: null,
    status: 'stopped',          // stopped | playing | paused | ff | rw | ended
    position: 0,
    duration: 0,
    angleL: 0,
    angleR: 0,
    vu: { vl: 0, vr: 0, nl: -48, nr: -48, velL: 0, velR: 0 },
    native: false,
    nativeLevel: null,
    seed: 1.7,
    modalTrackId: null,
    transitioning: false,
    ejecting: false
  };

  // ──────────────────────────── 네이티브 브리지 ────────────────────────────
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

  // ──────────────────────────── Web Audio 사운드 합성 ────────────────────────────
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
    }

    function clunk() {
      const c = ensure(); if (!c) return;
      const t = c.currentTime;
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
    }

    function eject() {
      clunk();
      const c = ensure(); if (!c) return;
      const t = c.currentTime + 0.13;
      const o = c.createOscillator(), g = c.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(235, t);
      o.frequency.exponentialRampToValueAtTime(430, t + 0.13);
      env(g, t, 0.004, 0.13, 0.15);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.3);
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
      unlock, click, clunk, eject, setMotor, windStart, windStop, caseOpen, caseClose,
      get ctx() { return ensure(); }
    };
  })();

  // ──────────────────────────── 카세트 SVG ────────────────────────────
  function hubMarkup(cx, cy) {
    let spokes = '';
    for (let i = 0; i < 6; i++) {
      spokes += `<rect x="${cx - 2}" y="${cy - 13.5}" width="4" height="9.2" rx="1.4" fill="#e6dfce" transform="rotate(${i * 60} ${cx} ${cy})"/>`;
    }
    return `<circle cx="${cx}" cy="${cy}" r="15.2" fill="#f1ecdf" stroke="#b6ae9d" stroke-width="1.5"/>
      ${spokes}
      <circle cx="${cx}" cy="${cy}" r="6.3" fill="#19110c"/>
      <circle cx="${cx}" cy="${cy}" r="6.3" fill="none" stroke="#8d8677" stroke-width="1"/>`;
  }

  function packRadius(progress, isLeft) {
    const r0 = 15.5, rMax = 38.5;
    const p = clamp(progress, 0, 1);
    const frac = isLeft ? (1 - p) : p;
    return Math.sqrt(r0 * r0 + frac * (rMax * rMax - r0 * r0));
  }

  function cassetteMarkup(track, opts) {
    opts = opts || {};
    const lab = labelOf(track);
    const pal = PALETTE[lab.color] || PALETTE.coral;
    const p = clamp(opts.progress == null ? 0.2 : opts.progress, 0, 1);
    const rL = packRadius(p, true).toFixed(2);
    const rR = packRadius(p, false).toFixed(2);
    const title = esc(fitTitle(lab.title, opts.maxChars || 15));
    const sub = esc(opts.sub || ('STEREO · ' + fmtTime(track.durationMs)));
    return `<svg class="cassette ${opts.cls || ''}" viewBox="0 0 360 228" xmlns="http://www.w3.org/2000/svg" data-track="${esc(track.id)}" aria-hidden="true" style="--shell:${pal.body};--shell-dark:${pal.bodyDark};--label:${pal.label};--label-dark:${pal.labelDark};--ink:${pal.ink}">
      <rect x="4" y="7" width="352" height="219" rx="17" fill="rgba(0,0,0,.34)"/>
      <rect x="4" y="3" width="352" height="218" rx="17" fill="var(--shell)"/>
      <rect x="4" y="3" width="352" height="218" rx="17" fill="url(#gShellShade)"/>
      <rect x="4" y="3" width="352" height="218" rx="17" fill="none" stroke="rgba(0,0,0,.34)" stroke-width="1.5"/>
      <rect x="13" y="6" width="334" height="3.4" rx="1.7" fill="#fff" opacity=".3"/>
      <circle cx="21" cy="19" r="4.2" fill="url(#gScrew)"/><path d="M18.6 19h4.8M21 16.6v4.8" stroke="#57554f" stroke-width="1"/>
      <circle cx="339" cy="19" r="4.2" fill="url(#gScrew)"/><path d="M336.6 19h4.8M339 16.6v4.8" stroke="#57554f" stroke-width="1"/>
      <circle cx="21" cy="207" r="4.2" fill="url(#gScrew)"/><path d="M18.6 207h4.8M21 204.6v4.8" stroke="#57554f" stroke-width="1"/>
      <circle cx="339" cy="207" r="4.2" fill="url(#gScrew)"/><path d="M336.6 207h4.8M339 204.6v4.8" stroke="#57554f" stroke-width="1"/>
      <rect x="30" y="12" width="300" height="58" rx="7" fill="var(--label)"/>
      <rect x="30" y="12" width="300" height="58" rx="7" fill="none" stroke="var(--label-dark)" stroke-width="1.5"/>
      <line x1="40" y1="55.5" x2="320" y2="55.5" stroke="var(--label-dark)" stroke-width="1" opacity=".85"/>
      <text class="label-title" x="40" y="42" font-size="23" font-weight="800" fill="var(--ink)" style="font-family:inherit;letter-spacing:.2px">${title}</text>
      <text x="40" y="66" font-size="8.5" font-weight="700" letter-spacing="1.5" fill="var(--ink)" opacity=".62" style="font-family:inherit">${sub}</text>
      <text x="320" y="66" text-anchor="end" font-size="8.5" font-weight="800" letter-spacing="1.3" fill="var(--ink)" opacity=".55" style="font-family:inherit">TD-80</text>
      <rect x="52" y="80" width="256" height="98" rx="15" fill="#0b0806"/>
      <rect x="52" y="80" width="256" height="98" rx="15" fill="url(#gWindow)"/>
      <rect x="52" y="80" width="256" height="98" rx="15" fill="none" stroke="rgba(255,255,255,.16)" stroke-width="1.5"/>
      <circle class="pack pack-l" cx="128" cy="128" r="${rL}" fill="url(#gPack)"/>
      <circle class="pack pack-l" cx="128" cy="128" r="${rL}" fill="url(#gPackRing)"/>
      <circle class="pack pack-r" cx="232" cy="128" r="${rR}" fill="url(#gPack)"/>
      <circle class="pack pack-r" cx="232" cy="128" r="${rR}" fill="url(#gPackRing)"/>
      <g class="reel reel-l" style="transform-origin:128px 128px">${hubMarkup(128, 128)}</g>
      <g class="reel reel-r" style="transform-origin:232px 128px">${hubMarkup(232, 128)}</g>
      <path d="M64 86 H112 L84 172 H62 Z" fill="#fff" opacity=".065"/>
      <path d="M270 86 H292 V100 L262 172 H246 Z" fill="#fff" opacity=".04"/>
      <path d="M88 178 H272 L292 201 H68 Z" fill="var(--shell-dark)" opacity=".5"/>
      <rect x="96" y="180" width="168" height="15" rx="4" fill="#0b0806" opacity=".26"/>
      <circle cx="86" cy="190" r="5" fill="#0b0806" opacity=".34"/>
      <circle cx="274" cy="190" r="5" fill="#0b0806" opacity=".34"/>
      <rect x="11" y="212.5" width="338" height="3" rx="1.5" fill="#fff" opacity=".13"/>
    </svg>`;
  }

  // ──────────────────────────── DOM 참조 ────────────────────────────
  const app = $('#app');
  const screenList = $('#screen-list');
  const screenPlayer = $('#screen-player');
  const deckSlot = $('#deck-slot');
  const slotLoaded = $('#slot-loaded');
  const shelfEl = $('#shelf');
  const shelfTrack = $('#shelf-track');
  const bayEl = $('#bay');
  const bayCassette = $('#bay-cassette');
  const btnPlay = $('#btn-play');
  const btnPause = $('#btn-pause');
  const btnStop = $('#btn-stop');
  const btnRew = $('#btn-rew');
  const btnFf = $('#btn-ff');
  const btnEject = $('#btn-eject');
  const seekEl = $('#seek');
  const seekFillEl = $('#seek-fill');
  const seekKnobEl = $('#seek-knob');
  const timeCurEl = $('#time-cur');
  const timeDurEl = $('#time-dur');
  const modalEl = $('#modal');
  const jewelEl = $('#jewel');
  const labelInputEl = $('#label-input');
  let vuNeedleL = null, vuNeedleR = null, vuPeak = null;

  // ──────────────────────────── VU 미터 만들기 ────────────────────────────
  function buildMeter() {
    const face = $('#vu-face'); if (!face) return;
    const cx = 150, cy = 127;
    const angleFor = v => -48 + v * 96;
    const pt = (deg, r) => { const a = deg * Math.PI / 180; return [cx + Math.sin(a) * r, cy - Math.cos(a) * r]; };
    const arc = (v0, v1, r) => {
      const a = pt(angleFor(v0), r), b = pt(angleFor(v1), r);
      return `M ${a[0].toFixed(1)} ${a[1].toFixed(1)} A ${r} ${r} 0 0 1 ${b[0].toFixed(1)} ${b[1].toFixed(1)}`;
    };
    let s = `<svg viewBox="0 0 300 132" preserveAspectRatio="xMidYMid meet" aria-hidden="true">`;
    s += `<defs><radialGradient id="vuGlow" cx=".5" cy=".26" r=".78"><stop offset="0" stop-color="#fff7dc" stop-opacity=".8"/><stop offset=".55" stop-color="#ffe3a2" stop-opacity=".18"/><stop offset="1" stop-color="#ffe3a2" stop-opacity="0"/></radialGradient></defs>`;
    s += `<ellipse cx="150" cy="48" rx="120" ry="74" fill="url(#vuGlow)"/>`;
    s += `<path d="${arc(0, 1, 104)}" fill="none" stroke="#3b2a18" stroke-width="1.6" opacity=".85"/>`;
    s += `<path d="${arc(0.8, 1, 104)}" fill="none" stroke="#b23a1c" stroke-width="3.2" stroke-linecap="round"/>`;
    for (let i = 0; i <= 20; i++) {
      const v = i / 20, deg = angleFor(v), major = i % 4 === 0;
      const a = pt(deg, major ? 88 : 95), b = pt(deg, 102);
      const col = v >= 0.8 ? '#a9341a' : '#3d2b19';
      s += `<line x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}" stroke="${col}" stroke-width="${major ? 2.1 : 1.15}" stroke-linecap="round"/>`;
    }
    const labels = [[0.0, '-20'], [0.25, '-10'], [0.46, '-5'], [0.66, '0'], [0.93, '+3']];
    for (const [v, txt] of labels) {
      const a = pt(angleFor(v), 71), col = v >= 0.8 ? '#a9341a' : '#3d2b19';
      s += `<text x="${a[0].toFixed(1)}" y="${(a[1] + 3.4).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="800" fill="${col}" style="font-family:inherit">${txt}</text>`;
    }
    s += `<text x="24" y="122" font-size="13" font-weight="900" letter-spacing="1.6" fill="#3d2b19" style="font-family:inherit">VU</text>`;
    s += `<path d="M124 130 Q150 92 176 130 Z" fill="#2e1f13" opacity=".92"/>`;
    s += `<g class="vu-needle vu-needle--l" transform="rotate(-48 ${cx} ${cy})"><line x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy - 100}" stroke="#2a1a0d" stroke-width="2.5" stroke-linecap="round"/></g>`;
    s += `<g class="vu-needle vu-needle--r" transform="rotate(-48 ${cx} ${cy})"><line x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy - 94}" stroke="#7c3d1a" stroke-width="2" stroke-linecap="round"/></g>`;
    s += `<circle cx="${cx}" cy="${cy}" r="5.2" fill="url(#gScrew)" stroke="#3a2a18" stroke-width="1"/>`;
    s += `<circle id="vu-peak" cx="266" cy="22" r="4.2" fill="#6b3a20" stroke="#3a2415" stroke-width="1"/>`;
    s += `</svg>`;
    face.innerHTML = s;
    vuNeedleL = face.querySelector('.vu-needle--l');
    vuNeedleR = face.querySelector('.vu-needle--r');
    vuPeak = face.querySelector('#vu-peak');
  }

  // ──────────────────────────── 라벨 색 견본 ────────────────────────────
  function renderSwatches() {
    const wrap = $('#swatches'); if (!wrap) return;
    wrap.innerHTML = PALETTE_KEYS.map(k => {
      const p = PALETTE[k];
      return `<button class="swatch" type="button" data-color="${k}" aria-label="${esc(p.name)}" title="${esc(p.name)}" style="background:linear-gradient(135deg, ${p.body} 0%, ${p.bodyDark} 100%)"></button>`;
    }).join('');
  }

  // ──────────────────────────── 목록 렌더 ────────────────────────────
  function renderShelf() {
    if (!shelfTrack) return;
    const cards = state.tracks.map((t, i) => {
      const lab = labelOf(t);
      const artist = t.artist || '알 수 없는 아티스트';
      const hint = (i === 0) ? `<div class="tape-card__hint">↑ 위로 밀어 넣기</div>` : '';
      return `<article class="tape-card" data-id="${escAttr(t.id)}" aria-label="${esc(lab.title)} — 위로 밀어 덱에 넣기">
        <div class="tape-card__stage">${hint}${cassetteMarkup(t, { progress: t.shelfProgress == null ? 0.2 : t.shelfProgress, maxChars: 15 })}</div>
        <div class="tape-card__meta">
          <span class="tape-card__title">${esc(lab.title)}</span>
          <span class="tape-card__sub">${esc(artist)} · ${fmtTime(t.durationMs)}</span>
        </div>
        <div class="tape-card__actions">
          <button class="mini-btn" type="button" data-act="case">케이스</button>
          <button class="mini-btn mini-btn--label" type="button" data-act="label">라벨</button>
        </div>
      </article>`;
    }).join('');
    const addTile = state.native ? '' : `<button class="add-card" type="button" aria-label="음원 추가">
        <span class="add-card__plus">＋</span><span>음원 추가</span><span class="add-card__sub">폰에 있는 노래 고르기</span>
      </button>`;
    shelfTrack.innerHTML = cards + addTile;
    const count = $('#shelf-count');
    if (count) count.textContent = state.tracks.length + '개';
  }

  function loadDemoTracks() {
    state.tracks = DEMO_TRACKS.map(t => Object.assign({ demo: true }, t));
    renderShelf();
  }

  // ──────────────────────────── 라벨 변경 반영 ────────────────────────────
  function refreshTrackLabel(id) {
    const t = state.tracks.find(x => x.id === id); if (!t) return;
    const lab = labelOf(t);
    const pal = PALETTE[lab.color] || PALETTE.coral;
    $$('.cassette').forEach(svg => {
      if (svg.getAttribute('data-track') !== id) return;
      svg.style.setProperty('--shell', pal.body);
      svg.style.setProperty('--shell-dark', pal.bodyDark);
      svg.style.setProperty('--label', pal.label);
      svg.style.setProperty('--label-dark', pal.labelDark);
      svg.style.setProperty('--ink', pal.ink);
      const tt = svg.querySelector('.label-title');
      if (tt) tt.textContent = fitTitle(lab.title, 15);
    });
    $$(`.tape-card[data-id="${escAttr(id)}"] .tape-card__title`).forEach(el => { el.textContent = lab.title; });
    if (state.current && state.current.id === id) {
      const pt = $('#player-title'); if (pt) pt.textContent = lab.title;
    }
    if (state.modalTrackId === id) {
      $('#modal-track-title').textContent = '케이스 · ' + lab.title;
      $('#jewel-lid-label').textContent = lab.title;
      jewelEl.style.setProperty('--label', pal.label);
      jewelEl.style.setProperty('--label-dark', pal.labelDark);
      jewelEl.style.setProperty('--ink', pal.ink);
      $('#jewel-inlay').style.background = `linear-gradient(135deg, ${pal.label} 0%, ${pal.bodyDark} 100%)`;
    }
  }

  // ──────────────────────────── 케이스 · 라벨 모달 ────────────────────────────
  let modalCloseTimer = null;
  function renderCaseContent(t) {
    const lab = labelOf(t);
    const pal = PALETTE[lab.color] || PALETTE.coral;
    $('#modal-track-title').textContent = '케이스 · ' + lab.title;
    jewelEl.style.setProperty('--label', pal.label);
    jewelEl.style.setProperty('--label-dark', pal.labelDark);
    jewelEl.style.setProperty('--ink', pal.ink);
    $('#jewel-inlay').style.background = `linear-gradient(135deg, ${pal.label} 0%, ${pal.bodyDark} 100%)`;
    $('#jewel-tray').innerHTML = cassetteMarkup(t, { progress: t.shelfProgress == null ? 0.2 : t.shelfProgress, maxChars: 14 });
    $('#jewel-lid-label').textContent = lab.title;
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
    sfx.unlock();
    sfx.caseOpen();
  }

  function closeCase() {
    if (modalEl.hidden) return;
    jewelEl.classList.remove('is-open');
    sfx.caseClose();
    state.modalTrackId = null;
    if (modalCloseTimer) clearTimeout(modalCloseTimer);
    modalCloseTimer = setTimeout(() => { modalEl.hidden = true; modalCloseTimer = null; }, 330);
  }

  // ──────────────────────────── 재생 화면 ────────────────────────────
  function updatePlayerMeta() {
    const t = state.current; if (!t) return;
    const lab = labelOf(t);
    $('#player-title').textContent = lab.title;
    $('#player-artist').textContent = (t.artist || '알 수 없는 아티스트') + ' · ' + fmtTime(state.duration || t.durationMs);
  }

  function renderPlayerCassette() {
    const t = state.current; if (!t) return;
    const dur = state.duration || 0;
    const p = dur > 0 ? clamp(state.position / dur, 0, 1) : 0;
    bayCassette.innerHTML = cassetteMarkup(t, { progress: p, cls: 'cassette--player', maxChars: 15 });
    bayCassette.style.transform = '';
    bayCassette.style.transition = '';
    bayCassette.classList.remove('is-entering');
    void bayCassette.offsetWidth;
    bayCassette.classList.add('is-entering');
  }

  function showPlayer() {
    renderPlayerCassette();
    updatePlayerMeta();
    app.classList.add('is-playing');
    screenPlayer.classList.add('is-active');
    screenPlayer.setAttribute('aria-hidden', 'false');
    screenList.setAttribute('aria-hidden', 'true');
    state.screen = 'player';
    updateButtons();
  }

  function closePlayer() {
    if (state.screen !== 'player') { state.ejecting = false; return; }
    app.classList.remove('is-playing', 'is-live');
    screenPlayer.classList.remove('is-active');
    screenPlayer.setAttribute('aria-hidden', 'true');
    screenList.setAttribute('aria-hidden', 'false');
    state.screen = 'list';
    state.current = null;
    state.status = 'stopped';
    state.position = 0;
    state.duration = 0;
    windCtx = null;
    uiCache.cur = ''; uiCache.dur = ''; uiCache.pct = -1;
    updateButtons();
    setTimeout(() => {
      bayCassette.innerHTML = '';
      bayCassette.style.transform = '';
      bayCassette.style.transition = '';
      bayCassette.style.opacity = '';
      bayEl.classList.remove('is-ejecting');
    }, 440);
  }

  // ──────────────────────────── 오디오 백엔드 (파일·네이티브·데모) ────────────────────────────
  const audioEl = new Audio();
  audioEl.preload = 'auto';
  audioEl.setAttribute('playsinline', '');
  let mediaAnalyser = null, mediaSource = null;

  function ensureAnalyser() {
    if (mediaAnalyser) return mediaAnalyser;
    const c = sfx.ctx; if (!c) return null;
    try {
      mediaSource = c.createMediaElementSource(audioEl);
      mediaAnalyser = c.createAnalyser();
      mediaAnalyser.fftSize = 256;
      mediaAnalyser.smoothingTimeConstant = 0.5;
      mediaSource.connect(mediaAnalyser);
      mediaAnalyser.connect(c.destination);
    } catch (e) { mediaAnalyser = null; }
    return mediaAnalyser;
  }

  audioEl.addEventListener('ended', () => {
    if (state.current && state.current.file && (state.status === 'playing')) {
      state.position = state.duration;
      onEnded();
    }
  });
  audioEl.addEventListener('loadedmetadata', () => {
    if (state.current && state.current.file && isFinite(audioEl.duration) && audioEl.duration > 0) {
      state.duration = Math.round(audioEl.duration * 1000);
      state.current.durationMs = state.duration;
      updatePlayerMeta();
    }
  });
  audioEl.addEventListener('error', () => {
    if (state.current && state.current.file) toast('이 음원 파일은 재생할 수 없어요');
  });

  function onEnded() {
    state.status = 'ended';
    sfx.setMotor(false);
    sfx.click(0.9);
    updateButtons();
  }

  function startPlayback(forceStart) {
    const t = state.current; if (!t) return;
    sfx.unlock();
    const dur = state.duration || 0;
    if (forceStart || state.status === 'ended' || (dur > 0 && state.position >= dur - 60)) {
      state.position = 0;
      state.angleL = 0; state.angleR = 0;
    }
    state.status = 'playing';
    if (t.native) {
      try {
        if (nativeLoadedId === t.id && !forceStart) {
          if (state.position > 0) nativePlayer.seekTo(Math.round(state.position));
          nativePlayer.resume();
        } else {
          nativePlayer.playTrack(t.id);
          nativeLoadedId = t.id;
          if (state.position > 0) {
            const targetPos = Math.round(state.position);
            setTimeout(() => { try { nativePlayer.seekTo(targetPos); } catch (e) {} }, 80);
          }
        }
      } catch (e) { toast('재생을 시작하지 못했어요'); }
    } else if (t.file) {
      try {
        if (audioEl.src !== t.url) { audioEl.src = t.url; audioEl.load(); }
        audioEl.currentTime = state.position / 1000;
      } catch (e) {}
      ensureAnalyser();
      const c = sfx.ctx;
      if (c && c.state === 'suspended') c.resume().catch(() => {});
      const p = audioEl.play();
      if (p && p.catch) p.catch(() => { toast('음원을 재생할 수 없어요. 다시 밀어 넣어 보세요.'); });
    }
    sfx.setMotor(!!t.demo);
    updateButtons();
  }

  function pausePlayback() {
    const t = state.current; if (!t) return;
    if (windCtx) endWindToPause();
    state.status = 'paused';
    if (t.file) { try { audioEl.pause(); } catch (e) {} }
    if (t.native) { try { nativePlayer.pause(); } catch (e) {} }
    sfx.setMotor(false);
    updateButtons();
  }

  function stopPlayback() {
    const t = state.current; if (!t) return;
    if (windCtx) { windCtx = null; sfx.windStop(true); }
    if (t.file) { try { audioEl.pause(); audioEl.currentTime = 0; } catch (e) {} }
    if (t.native) { try { nativePlayer.stop(); } catch (e) {} nativeLoadedId = null; }
    state.status = 'stopped';
    state.position = 0;
    sfx.setMotor(false);
    updateButtons();
  }

  function seekTo(ms) {
    const t = state.current; if (!t) return;
    const dur = state.duration || t.durationMs || 0;
    const pos = clamp(Number(ms) || 0, 0, dur || 0);
    state.position = pos;
    if (t.file) { try { audioEl.currentTime = pos / 1000; } catch (e) {} }
    if (t.native) { try { nativePlayer.seekTo(Math.round(pos)); } catch (e) {} }
    if (state.status === 'ended' && pos < dur - 20) { state.status = 'paused'; updateButtons(); }
    updateProgressUI();
  }

  function syncBackendPosition() {
    const t = state.current; if (!t) return;
    if (t.file) { try { audioEl.currentTime = state.position / 1000; } catch (e) {} }
    if (t.native) { try { nativePlayer.seekTo(Math.round(state.position)); } catch (e) {} }
  }

  function resumeBackendAt(pos) {
    const t = state.current; if (!t) return;
    if (t.file) {
      try { audioEl.currentTime = pos / 1000; } catch (e) {}
      ensureAnalyser();
      const p = audioEl.play();
      if (p && p.catch) p.catch(() => {});
    } else if (t.native) {
      try { nativePlayer.seekTo(Math.round(pos)); nativePlayer.resume(); } catch (e) {}
    }
    sfx.setMotor(!!t.demo);
  }

  // ──────────────────────────── 되감기·빨리감기 ────────────────────────────
  const WIND_RATE = 18; // 실제 시간 대비 18배속
  let windCtx = null;    // { dir, p0, t0, lastSync, prev }

  function windStart(dir) {
    const t = state.current; if (!t || state.ejecting) return;
    if (windCtx) endWindToPause();
    const prev = (state.status === 'playing') ? 'playing' : (state.status === 'paused' ? 'paused' : 'paused');
    state.status = dir;
    windCtx = { dir, p0: state.position, t0: performance.now(), lastSync: 0, prev };
    if (t.file) { try { audioEl.pause(); } catch (e) {} }
    if (t.native) { try { nativePlayer.pause(); } catch (e) {} }
    sfx.setMotor(false);
    sfx.windStart(dir);
    updateButtons();
  }

  function endWindEdge() {
    if (!windCtx) return;
    const w = windCtx; windCtx = null;
    sfx.windStop();
    sfx.click(0.9);
    state.status = 'paused';
    syncBackendPosition();
    sfx.setMotor(false);
    updateButtons();
  }

  function endWindToPause() {
    if (!windCtx) return;
    windCtx = null;
    sfx.windStop();
    state.status = 'paused';
    syncBackendPosition();
    sfx.setMotor(false);
    updateButtons();
  }

  function endWind() {
    if (!windCtx) return;
    const w = windCtx;
    const now = performance.now();
    const elapsed = now - w.t0;
    const dur = state.duration || 0;
    const quickTap = elapsed < 190;
    if (quickTap) {
      state.position = clamp(w.p0 + (w.dir === 'ff' ? 5000 : -5000), 0, dur || w.p0);
    }
    windCtx = null;
    sfx.windStop();
    if (quickTap) sfx.click(0.6);
    const canResume = (w.prev === 'playing') && (dur === 0 || state.position < dur - 6);
    if (canResume) {
      state.status = 'playing';
      resumeBackendAt(state.position);
    } else {
      state.status = 'paused';
      syncBackendPosition();
      sfx.setMotor(false);
    }
    updateButtons();
  }

  // ──────────────────────────── 삽입 애니메이션 ────────────────────────────
  function beginTrack(track) {
    state.current = track;
    state.duration = track.durationMs || 0;
    state.position = 0;
    state.angleL = 0; state.angleR = 0;
    state.seed = track.seed || (2 + (String(track.title || '').length * 0.37));
    state.vu.vl = 0; state.vu.vr = 0;
    state.vu.nl = -48; state.vu.nr = -48; state.vu.velL = 0; state.vu.velR = 0;
    app.classList.add('has-inserted');
    uiCache.cur = ''; uiCache.dur = ''; uiCache.pct = -1;
    startPlayback(true);
  }

  function insertTrack(card, trackId) {
    const track = state.tracks.find(t => t.id === trackId);
    if (!track || state.transitioning) return;
    state.transitioning = true;
    const stage = card.querySelector('.tape-card__stage') || card;
    const from = stage.getBoundingClientRect();
    const slotInner = deckSlot.querySelector('.slot-inner');
    const slotRect = slotInner.getBoundingClientRect();
    const targetW = Math.min(slotRect.width - 24, (slotRect.height - 14) * (360 / 228));
    const targetH = targetW * (228 / 360);
    const tx = (slotRect.left + (slotRect.width - targetW) / 2) - from.left;
    const ty = (slotRect.top + (slotRect.height - targetH) / 2) - from.top;
    const scale = targetW / from.width;

    const fly = $('#flying');
    fly.innerHTML = cassetteMarkup(track, { progress: 0.06, maxChars: 15 });
    fly.style.display = 'block';
    fly.style.width = from.width + 'px';
    fly.style.height = from.height + 'px';
    fly.style.left = from.left + 'px';
    fly.style.top = from.top + 'px';
    fly.style.opacity = '1';
    card.style.visibility = 'hidden';
    deckSlot.classList.add('is-ready');
    deckSlot.style.setProperty('--pull', '1');
    vib(12);

    // 사용자 제스처 안에서 바로 재생을 시작 (iOS 자동 재생 제한 대비)
    beginTrack(track);

    const anim = fly.animate([
      { transform: 'translate3d(0px, 0px, 0) scale(1) rotate(0deg)', opacity: 1 },
      { transform: `translate3d(${(tx * 0.5).toFixed(1)}px, ${(ty * 0.58).toFixed(1)}px, 0) scale(${(1 - (1 - scale) * 0.3).toFixed(4)}) rotate(-3deg)`, offset: 0.55 },
      { transform: `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${scale.toFixed(4)}) rotate(0deg)`, opacity: 1 }
    ], { duration: 450, easing: 'cubic-bezier(.3,.72,.25,1)', fill: 'forwards' });

    let landed = false;
    const land = () => {
      if (landed) return; landed = true;
      try { fly.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 110, fill: 'forwards' }); } catch (e) {}
      setTimeout(() => { fly.style.display = 'none'; fly.innerHTML = ''; }, 130);
      slotLoaded.innerHTML = cassetteMarkup(track, { progress: 0.04, maxChars: 15 });
      deckSlot.classList.add('is-loaded');
      sfx.clunk(); vib(18);
      setTimeout(() => {
        card.style.visibility = '';
        card.style.transform = '';
        card.style.zIndex = '';
        card.classList.remove('is-dragging');
        deckSlot.classList.remove('is-ready', 'is-loaded');
        slotLoaded.innerHTML = '';
        deckSlot.style.setProperty('--pull', '0');
        showPlayer();
        state.transitioning = false;
      }, 235);
    };
    if (anim && anim.finished && anim.finished.then) {
      anim.finished.then(land).catch(land);
      setTimeout(land, 720);
    } else {
      setTimeout(land, 470);
    }
  }

  // ──────────────────────────── 꺼내기 (EJECT) ────────────────────────────
  function ejectToShelf(startPull) {
    if (state.screen !== 'player' || !state.current || state.ejecting) return;
    state.ejecting = true;
    bayDrag = null;
    if (shelfDrag) shelfDrag = null;
    if (windCtx) { windCtx = null; sfx.windStop(true); }
    const t = state.current;
    if (t.file) { try { audioEl.pause(); audioEl.currentTime = 0; } catch (e) {} }
    if (t.native) { try { nativePlayer.stop(); } catch (e) {} nativeLoadedId = null; }
    state.status = 'stopped';
    state.position = 0;
    sfx.setMotor(false);
    sfx.windStop(true);
    sfx.eject(); vib(14);
    updateButtons();
    bayEl.classList.add('is-ejecting');
    bayCassette.style.transition = 'none';
    bayCassette.style.transform = '';
    bayCassette.style.opacity = '';
    const svg = bayCassette.querySelector('svg');
    const p0 = Math.max(0, startPull || 0);
    let finished = false;
    const finish = () => {
      if (finished) return; finished = true;
      state.ejecting = false;
      closePlayer();
    };
    if (svg && svg.animate) {
      const anim = svg.animate([
        { transform: `translateY(${p0.toFixed(1)}px) rotate(0deg) scale(1)`, opacity: 1 },
        { transform: 'translateY(-16px) rotate(-1.2deg) scale(1.012)', opacity: 1, offset: 0.24 },
        { transform: 'translateY(205px) rotate(5deg) scale(.9)', opacity: 0 }
      ], { duration: 520, easing: 'cubic-bezier(.45,0,.7,1)', fill: 'forwards' });
      if (anim.finished && anim.finished.then) anim.finished.then(finish).catch(finish);
      setTimeout(finish, 760);
    } else {
      setTimeout(finish, 460);
    }
  }

  // ──────────────────────────── 버튼·진행 UI ────────────────────────────
  function updateButtons() {
    const st = state.status, cur = !!state.current;
    btnPlay.classList.toggle('active', cur && st === 'playing');
    btnPause.classList.toggle('active', cur && st === 'paused');
    btnRew.classList.toggle('active', cur && st === 'rw');
    btnFf.classList.toggle('active', cur && st === 'ff');
    app.classList.toggle('is-live', cur && st === 'playing');
  }

  const uiCache = { cur: '', dur: '', pct: -1 };
  function updateProgressUI() {
    const dur = state.duration || 0;
    const pos = clamp(state.position, 0, dur || Math.max(0, state.position));
    const p = dur > 0 ? clamp(pos / dur, 0, 1) : 0;
    const curTxt = fmtTime(pos), durTxt = fmtTime(dur);
    if (timeCurEl && curTxt !== uiCache.cur) { timeCurEl.textContent = curTxt; uiCache.cur = curTxt; }
    if (timeDurEl && durTxt !== uiCache.dur) { timeDurEl.textContent = durTxt; uiCache.dur = durTxt; }
    const pct = Math.round(p * 1000) / 10;
    if (pct !== uiCache.pct) {
      uiCache.pct = pct;
      if (seekFillEl) seekFillEl.style.width = pct + '%';
      if (seekKnobEl) seekKnobEl.style.left = pct + '%';
      if (seekEl) seekEl.setAttribute('aria-valuenow', String(Math.round(pct)));
    }
  }

  // ──────────────────────────── VU · 릴 애니메이션 ────────────────────────────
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

  function computeVuTarget(now) {
    if (state.status !== 'playing' || !state.current) return [0, 0];
    const t = state.current;
    if (t.native) {
      const nl = state.nativeLevel;
      if (nl && (now - nl.t) < 360) return [nl.l, nl.r];
      return synthLevels(now / 1000, state.seed);
    }
    if (t.file && mediaAnalyser) {
      try {
        const arr = new Uint8Array(mediaAnalyser.fftSize);
        mediaAnalyser.getByteTimeDomainData(arr);
        let sum = 0;
        for (let i = 0; i < arr.length; i++) { const v = (arr[i] - 128) / 128; sum += v * v; }
        const rms = Math.sqrt(sum / arr.length);
        const lvl = clamp(rms * 3.6, 0, 1);
        const wob = Math.sin(now / 140) * 0.05;
        return [clamp(lvl + wob, 0, 1), clamp(lvl * 0.94 - wob, 0, 1)];
      } catch (e) { /* 분석 불가 시 합성으로 */ }
    }
    return synthLevels(now / 1000, state.seed);
  }

  function updateVU(now, dt) {
    if (!vuNeedleL || !vuNeedleR) return;
    const target = computeVuTarget(now);
    const v = state.vu;
    v.vl += (target[0] - v.vl) * Math.min(1, dt * 20);
    v.vr += (target[1] - v.vr) * Math.min(1, dt * 20);
    const tL = -48 + v.vl * 96, tR = -48 + v.vr * 96;
    const k = 135, d = 14;
    v.velL += ((tL - v.nl) * k - v.velL * d) * dt;
    v.nl = clamp(v.nl + v.velL * dt, -54, 54);
    v.velR += ((tR - v.nr) * k - v.velR * d) * dt;
    v.nr = clamp(v.nr + v.velR * dt, -54, 54);
    vuNeedleL.setAttribute('transform', `rotate(${v.nl.toFixed(2)} 150 127)`);
    vuNeedleR.setAttribute('transform', `rotate(${v.nr.toFixed(2)} 150 127)`);
    if (vuPeak) vuPeak.setAttribute('fill', Math.max(v.vl, v.vr) > 0.82 ? '#ff5a2a' : '#6b3a20');
  }

  function updateReels(dt) {
    if (state.screen !== 'player' || !state.current) return;
    const dur = state.duration || 0;
    const p = dur > 0 ? clamp(state.position / dur, 0, 1) : 0;
    const rL = packRadius(p, true), rR = packRadius(p, false);
    const packsL = bayCassette.querySelectorAll('.pack-l');
    const packsR = bayCassette.querySelectorAll('.pack-r');
    packsL.forEach(c => c.setAttribute('r', rL.toFixed(2)));
    packsR.forEach(c => c.setAttribute('r', rR.toFixed(2)));
    const st = state.status;
    let spin = false, mult = 1, sign = -1;
    if (st === 'playing') { spin = true; sign = -1; mult = 1; }
    else if (st === 'ff') { spin = true; sign = -1; mult = 9; }
    else if (st === 'rw') { spin = true; sign = 1; mult = 9; }
    if (spin) {
      // 릴이 감긴 양(반지름)에 반비례해 빨리 돈다
      state.angleL += sign * mult * (2100 / Math.max(16, rL)) * dt;
      state.angleR += sign * mult * (2100 / Math.max(16, rR)) * dt;
      state.angleL %= 360; state.angleR %= 360;
    }
    const elL = bayCassette.querySelector('.reel-l');
    const elR = bayCassette.querySelector('.reel-r');
    if (elL) elL.style.transform = `rotate(${state.angleL.toFixed(2)}deg)`;
    if (elR) elR.style.transform = `rotate(${state.angleR.toFixed(2)}deg)`;
  }

  // ──────────────────────────── 재생 시계 ────────────────────────────
  function tickPlayback(now, dt) {
    const t = state.current;
    if (!t) return;
    if (windCtx) {
      const w = windCtx;
      const dir = w.dir === 'ff' ? 1 : -1;
      const dur = state.duration || 0;
      const el = (now - w.t0) * WIND_RATE;
      const np = dur > 0 ? clamp(w.p0 + dir * el, 0, dur) : w.p0;
      state.position = np;
      if ((dir > 0 && dur > 0 && np >= dur) || (dir < 0 && np <= 0)) { endWindEdge(); return; }
      if (now - w.lastSync > 110) { w.lastSync = now; syncBackendPosition(); }
      return;
    }
    if (state.status === 'playing') {
      if (t.demo) {
        const dur = state.duration || t.durationMs || 0;
        state.position += dt * 1000;
        if (dur > 0 && state.position >= dur) { state.position = dur; onEnded(); }
      } else if (t.file) {
        if (!audioEl.paused) state.position = (audioEl.currentTime || 0) * 1000 || state.position;
        if (isFinite(audioEl.duration) && audioEl.duration > 0.5) {
          const dms = Math.round(audioEl.duration * 1000);
          if (Math.abs(dms - state.duration) > 450) { state.duration = dms; t.durationMs = dms; updatePlayerMeta(); }
        }
      }
    }
  }

  function startNativePolling() {
    setInterval(() => {
      if (!state.native) return;
      if (state.screen !== 'player' || !state.current || !state.current.native) return;
      if (windCtx || state.status !== 'playing' || state.ejecting) return;
      try {
        const pos = Number(nativePlayer.getPosition()) || 0;
        const dur = Number(nativePlayer.getDuration()) || 0;
        if (dur > 0) state.duration = dur;
        state.position = clamp(pos, 0, state.duration || pos);
      } catch (e) {}
    }, 220);
  }

  function applyNativeTracks(arr) {
    if (!Array.isArray(arr) || !arr.length) return;
    const tracks = arr.slice(0, 200).map((x, i) => ({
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
    const banner = $('#native-banner'); if (banner) banner.hidden = true;
    renderShelf();
    if (state.current && state.current.native) {
      const found = tracks.find(x => x.id === state.current.id);
      if (found) state.current = found;
    }
  }

  function onNativeState(o) {
    if (!o || !state.native) return;
    if (state.screen !== 'player' || !state.current) return;
    if (o.trackId && String(o.trackId) !== state.current.id) return;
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

  let lastTs = 0;
  function frame(now) {
    const dt = Math.min(0.05, lastTs ? (now - lastTs) / 1000 : 0.016);
    lastTs = now;
    tickPlayback(now, dt);
    if (state.screen === 'player') updateReels(dt);
    updateVU(now, Math.min(dt, 0.03));
    updateProgressUI();
    requestAnimationFrame(frame);
  }

  // ──────────────────────────── 제스처: 목록 카세트 밀어 올리기 ────────────────────────────
  let shelfDrag = null;
  let dragMoved = false;

  function onShelfPointerDown(e) {
    if (state.screen !== 'list' || state.transitioning) return;
    const target = e.target;
    if (target.closest('.mini-btn') || target.closest('.add-card')) return;
    const card = target.closest('.tape-card');
    if (!card) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    shelfDrag = {
      card, id: card.getAttribute('data-id'), pointerId: e.pointerId,
      startX: e.clientX, startY: e.clientY, active: false, dy: 0,
      lastY: e.clientY, lastT: performance.now(), vel: 0
    };
    dragMoved = false;
  }

  function onShelfPointerMove(e) {
    if (!shelfDrag || e.pointerId !== shelfDrag.pointerId) return false;
    const d = shelfDrag;
    const dx = e.clientX - d.startX, dy = e.clientY - d.startY;
    if (!d.active) {
      if (dy < -7 && Math.abs(dy) > Math.abs(dx) * 1.15) {
        d.active = true; dragMoved = true;
        try { d.card.setPointerCapture(e.pointerId); } catch (err) {}
        d.card.classList.add('is-dragging');
        app.classList.add('is-dragging');
        app.classList.remove('has-inserted');
        sfx.unlock(); vib(8);
      } else if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy)) {
        shelfDrag = null; return false; // 가로 스크롤에 양보
      } else {
        return false;
      }
    }
    if (e.cancelable) e.preventDefault();
    const raw = dy > 0 ? dy * 0.14 : dy;
    d.dy = raw;
    const lift = clamp(-raw / 900, 0, 0.055);
    d.card.style.transform = `translate3d(0, ${raw.toFixed(1)}px, 0) scale(${(1 + lift).toFixed(4)}) rotate(${clamp(-raw / 130, 0, 2.6).toFixed(2)}deg)`;
    d.card.style.zIndex = '6';
    const progress = clamp(-raw / 132, 0, 1);
    deckSlot.style.setProperty('--pull', progress.toFixed(3));
    deckSlot.classList.toggle('is-ready', progress > 0.42);
    const now = performance.now();
    const dt = Math.max(1, now - d.lastT);
    const inst = ((e.clientY - d.lastY) / dt) * 1000;
    d.vel = d.vel * 0.55 + inst * 0.45;
    d.lastY = e.clientY; d.lastT = now;
    return true;
  }

  function onShelfPointerUp(e) {
    if (!shelfDrag || e.pointerId !== shelfDrag.pointerId) return;
    const d = shelfDrag; shelfDrag = null;
    if (!d.active) return;
    if (e.cancelable) e.preventDefault();
    app.classList.remove('is-dragging');
    d.card.classList.remove('is-dragging');
    const shouldInsert = (-d.dy > 78) || (d.vel < -480 && -d.dy > 22);
    if (shouldInsert) {
      deckSlot.classList.add('is-ready');
      insertTrack(d.card, d.id);
    } else {
      d.card.style.transform = '';
      d.card.style.zIndex = '';
      deckSlot.classList.remove('is-ready');
      deckSlot.style.setProperty('--pull', '0');
    }
  }

  function cancelShelfDrag(e) {
    if (!shelfDrag || e.pointerId !== shelfDrag.pointerId) return;
    const d = shelfDrag; shelfDrag = null;
    if (d.active) {
      app.classList.remove('is-dragging');
      d.card.classList.remove('is-dragging');
      d.card.style.transform = '';
      d.card.style.zIndex = '';
      deckSlot.classList.remove('is-ready');
      deckSlot.style.setProperty('--pull', '0');
    }
  }

  // ──────────────────────────── 제스처: 재생 화면 아래로 밀어 꺼내기 ────────────────────────────
  let bayDrag = null;
  let bayDragDy = 0;

  function onBayPointerDown(e) {
    if (state.screen !== 'player' || !state.current || state.ejecting) return;
    if (e.target.closest('button')) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    bayDrag = {
      pointerId: e.pointerId, startX: e.clientX, startY: e.clientY,
      dy: 0, active: false, lastY: e.clientY, lastT: performance.now(), vel: 0
    };
    bayDragDy = 0;
  }

  function handleBayMove(e) {
    if (!bayDrag || e.pointerId !== bayDrag.pointerId) return false;
    const d = bayDrag;
    const dx = e.clientX - d.startX, dy = e.clientY - d.startY;
    if (!d.active) {
      if (dy > 7 && dy > Math.abs(dx) * 1.1) {
        d.active = true;
        try { bayEl.setPointerCapture(e.pointerId); } catch (err) {}
        bayEl.classList.add('is-ejecting');
        sfx.unlock(); vib(8);
      } else if (Math.abs(dx) > 14) {
        bayDrag = null; return false;
      } else {
        return false;
      }
    }
    if (e.cancelable) e.preventDefault();
    d.dy = Math.min(dy, 230);
    bayDragDy = d.dy;
    bayCassette.style.transition = 'none';
    bayCassette.style.transform = `translateY(${d.dy.toFixed(1)}px) rotate(${Math.min(4.5, d.dy * 0.022).toFixed(2)}deg) scale(${(1 - Math.min(0.05, d.dy / 4600)).toFixed(4)})`;
    bayCassette.style.opacity = clamp(1 - Math.max(0, d.dy - 95) / 130, 0.12, 1).toFixed(3);
    const now = performance.now();
    const dt = Math.max(1, now - d.lastT);
    const inst = ((e.clientY - d.lastY) / dt) * 1000;
    d.vel = d.vel * 0.5 + inst * 0.5;
    d.lastY = e.clientY; d.lastT = now;
    return true;
  }

  function onBayPointerUp(e) {
    if (!bayDrag || e.pointerId !== bayDrag.pointerId) return;
    const d = bayDrag; bayDrag = null;
    if (!d.active) return;
    if (e.cancelable) e.preventDefault();
    const shouldEject = d.dy > 64 || (d.vel > 460 && d.dy > 16);
    if (shouldEject) {
      ejectToShelf(d.dy);
    } else {
      bayEl.classList.remove('is-ejecting');
      bayCassette.style.transition = 'transform .34s cubic-bezier(.2,.9,.3,1.15), opacity .2s ease';
      bayCassette.style.transform = '';
      bayCassette.style.opacity = '';
      setTimeout(() => { bayCassette.style.transition = ''; }, 370);
    }
  }

  function cancelBayDrag(e) {
    if (!bayDrag || e.pointerId !== bayDrag.pointerId) return;
    const d = bayDrag; bayDrag = null;
    if (d.active) {
      bayEl.classList.remove('is-ejecting');
      bayCassette.style.transition = 'transform .34s cubic-bezier(.2,.9,.3,1.15), opacity .2s ease';
      bayCassette.style.transform = '';
      bayCassette.style.opacity = '';
      setTimeout(() => { bayCassette.style.transition = ''; }, 370);
    }
  }

  // ──────────────────────────── 파일 선택기 ────────────────────────────
  function addFiles(files) {
    const list = Array.from(files || []).filter(f => f && ((f.type && f.type.indexOf('audio/') === 0) || /\.(mp3|m4a|aac|wav|flac|ogg|opus|wma)$/i.test(f.name)));
    if (!list.length) { toast('음원 파일을 골라 주세요'); return; }
    list.forEach((file, idx) => {
      const id = 'file:' + file.name + ':' + file.size + ':' + Date.now() + ':' + idx;
      const title = (file.name.replace(/\.[^.]+$/, '') || '이름 없는 테이프').slice(0, 24);
      const track = {
        id, title, artist: '내 음원', album: '', durationMs: 0,
        color: PALETTE_KEYS[(state.tracks.length + idx) % PALETTE_KEYS.length],
        file: true, url: URL.createObjectURL(file),
        shelfProgress: 0.12 + (idx % 4) * 0.12
      };
      state.tracks.unshift(track);
      const probe = new Audio();
      probe.preload = 'metadata';
      probe.src = track.url;
      probe.addEventListener('loadedmetadata', () => {
        if (isFinite(probe.duration) && probe.duration > 0) {
          track.durationMs = Math.round(probe.duration * 1000);
          const sub = document.querySelector(`.tape-card[data-id="${escAttr(id)}"] .tape-card__sub`);
          if (sub) sub.textContent = track.artist + ' · ' + fmtTime(track.durationMs);
        }
      });
    });
    renderShelf();
    if (shelfTrack) shelfTrack.scrollTo({ left: 0, behavior: 'smooth' });
    app.classList.remove('has-inserted');
    toast(list.length + '개 추가됨 · 카세트를 위로 밀어 넣어 보세요');
  }

  // ──────────────────────────── 토스트 ────────────────────────────
  let toastTimer = null;
  function toast(msg) {
    const el = $('#toast'); if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    requestAnimationFrame(() => el.classList.add('is-show'));
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove('is-show');
      toastTimer = setTimeout(() => { el.hidden = true; }, 300);
    }, 2400);
  }

  // ──────────────────────────── 버튼 바인딩 ────────────────────────────
  const seekState = { id: null };

  function applySeekFromX(clientX) {
    const rect = seekEl.getBoundingClientRect();
    const padX = 10;
    const ratio = clamp((clientX - rect.left - padX) / Math.max(1, rect.width - padX * 2), 0, 1);
    const dur = state.duration || 0;
    seekTo(ratio * dur);
  }

  function bindHoldButton(btn, dir) {
    let active = false;
    const down = e => {
      if (active || !state.current || state.ejecting) return;
      e.preventDefault();
      active = true;
      try { btn.setPointerCapture(e.pointerId); } catch (err) {}
      btn.classList.add('is-down');
      sfx.unlock();
      sfx.click(0.7);
      windStart(dir);
    };
    const up = e => {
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
        e.preventDefault(); active = true; btn.classList.add('is-down'); sfx.unlock(); sfx.click(0.7); windStart(dir);
      }
    });
    btn.addEventListener('keyup', e => {
      if ((e.key === ' ' || e.key === 'Enter') && active) {
        active = false; btn.classList.remove('is-down'); if (windCtx) endWind();
      }
    });
  }

  function bindEvents() {
    // 첫 터치에서 Web Audio 깨우기
    document.addEventListener('pointerdown', () => sfx.unlock(), { capture: true, passive: true });
    document.addEventListener('click', () => sfx.unlock(), { capture: true, passive: true });

    // 목록 카세트
    shelfTrack.addEventListener('pointerdown', onShelfPointerDown);
    shelfTrack.addEventListener('click', e => {
      const btn = e.target.closest('.mini-btn');
      if (btn) {
        const card = btn.closest('.tape-card');
        if (card) openCase(card.getAttribute('data-id'));
        return;
      }
      if (e.target.closest('.add-card')) { $('#file-input').click(); return; }
      const card = e.target.closest('.tape-card');
      if (card && !dragMoved && state.screen === 'list' && !state.transitioning) {
        toast('카세트를 위로 밀어 넣으면 덱에 꽂혀요 ↑');
      }
      dragMoved = false;
    });

    // 창 전체 포인터 추적 (카세트 밀기 · 꺼내기)
    window.addEventListener('pointermove', e => {
      if (onShelfPointerMove(e)) return;
      handleBayMove(e);
    }, { passive: false });
    window.addEventListener('pointerup', e => { onShelfPointerUp(e); onBayPointerUp(e); });
    window.addEventListener('pointercancel', e => { cancelShelfDrag(e); cancelBayDrag(e); });

    // 파일 추가
    $('#btn-add').addEventListener('click', () => $('#file-input').click());
    $('#file-input').addEventListener('change', e => {
      addFiles(e.target.files);
      e.target.value = '';
    });

    // 재생 화면 버튼
    btnPlay.addEventListener('click', () => {
      if (!state.current) return;
      sfx.unlock(); sfx.click();
      if (state.status === 'playing' || state.status === 'ff' || state.status === 'rw') return;
      startPlayback(false);
    });
    btnPause.addEventListener('click', () => {
      if (!state.current) return;
      sfx.click();
      if (windCtx) { endWindToPause(); return; }
      if (state.status === 'paused') return;
      pausePlayback();
    });
    btnStop.addEventListener('click', () => {
      if (!state.current) return;
      sfx.click();
      stopPlayback();
    });
    bindHoldButton(btnRew, 'rw');
    bindHoldButton(btnFf, 'ff');
    btnEject.addEventListener('click', () => { sfx.unlock(); ejectToShelf(0); });

    // 꺼내기: 덱 아래로 밀기
    bayEl.addEventListener('pointerdown', onBayPointerDown);

    // 진행 막대
    seekEl.addEventListener('pointerdown', e => {
      if (!state.current) return;
      e.preventDefault();
      sfx.unlock();
      if (windCtx) endWindToPause();
      seekState.id = e.pointerId;
      try { seekEl.setPointerCapture(e.pointerId); } catch (err) {}
      applySeekFromX(e.clientX);
    });
    seekEl.addEventListener('pointermove', e => { if (seekState.id !== e.pointerId) return; e.preventDefault(); applySeekFromX(e.clientX); });
    const endSeek = e => { if (seekState.id === e.pointerId) { seekState.id = null; sfx.click(0.45); } };
    seekEl.addEventListener('pointerup', endSeek);
    seekEl.addEventListener('pointercancel', endSeek);

    // 케이스 · 라벨 모달
    $('#btn-case').addEventListener('click', () => { if (state.current) openCase(state.current.id); });
    $('#btn-label').addEventListener('click', () => { if (state.current) openCase(state.current.id); });
    $('#modal-close').addEventListener('click', closeCase);
    modalEl.addEventListener('click', e => { if (e.target && e.target.dataset && e.target.dataset.close) closeCase(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !modalEl.hidden) closeCase(); });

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
      const t = state.tracks.find(x => x.id === id); if (!t) return;
      const cur = labelStore[id] || {};
      labelStore[id] = Object.assign({}, cur, { color: sw.dataset.color });
      saveLabels();
      $$('.swatch').forEach(b => b.classList.toggle('is-sel', b === sw));
      refreshTrackLabel(id);
      sfx.unlock(); sfx.click(0.5);
    });
  }

  // ──────────────────────────── 시작 ────────────────────────────
  function init() {
    buildMeter();
    renderSwatches();
    bindEvents();

    if (state.native) {
      const addBtn = $('#btn-add'); if (addBtn) addBtn.hidden = true;
      let list = [];
      try { list = JSON.parse(nativePlayer.listTracks() || '[]'); } catch (e) { list = []; }
      if (Array.isArray(list) && list.length) {
        applyNativeTracks(list);
      } else {
        loadDemoTracks();
        const banner = $('#native-banner');
        if (banner) {
          banner.hidden = false;
          banner.textContent = '폰에 저장된 음원을 찾는 중이에요 · 권한을 허용하면 음원이 여기에 나타나요';
        }
      }
      try { nativePlayer.requestPermission(); } catch (e) {}
      startNativePolling();
    } else {
      loadDemoTracks();
    }
    requestAnimationFrame(frame);
  }

  // 검증용 (내부 상태 읽기 전용 아님 — 테스트 스크립트에서만 사용)
  window.__TD__ = {
    state,
    openCase, closeCase, insertTrack, ejectToShelf, showPlayer, beginTrack,
    renderShelf, loadDemoTracks, seekTo, windStart, endWind, startPlayback,
    PALETTE, DEMO_TRACKS
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

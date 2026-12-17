// Viewer B: Traditional Hon-kaya wooden Chu Shogi board, beveled Tsuge
// boxwood SVG pieces, smooth movement animations (including Lion double moves,
// double captures, igui/jitto, jumps, and promotions), Web Audio wooden sound
// effects, board orientation flip, and auto-replay.
(() => {
  "use strict";

  const SVG_NS = "http://www.w3.org/2000/svg";

  // ---- Preferences (persisted in localStorage) ---------------------------
  function readBoolPref(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      if (v === "0" || v === "false") return false;
      if (v === "1" || v === "true") return true;
    } catch (_) { /* storage blocked */ }
    return fallback;
  }
  function writeBoolPref(key, val) {
    try { localStorage.setItem(key, val ? "1" : "0"); } catch (_) { /* storage blocked */ }
  }

  // ---- Deterministic Hon-kaya wooden board texture -----------------------
  function buildKayaWoodUrl() {
    const W = 640, H = 688;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    // 1. Base warm golden Hon-kaya wood gradient (subtle top-left light)
    const base = ctx.createLinearGradient(0, 0, W, H);
    base.addColorStop(0.0, "#e1b66c");
    base.addColorStop(0.45, "#d6a456");
    base.addColorStop(1.0, "#c89344");
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, W, H);

    // Seeded PRNG (mulberry32) so texture is consistent and pleasant
    let seed = 0x51a7c3d9;
    const rand = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    // 2. Organic irregular vertical Hon-kaya wood grain (multi-octave value noise)
    const img = ctx.getImageData(0, 0, W, H);
    const d = img.data;
    const makeNoise1D = (n) => {
      const pts = new Float32Array(n + 2);
      for (let i = 0; i < pts.length; i++) pts[i] = rand() * 2 - 1;
      return (u) => {
        const clamped = Math.max(0, Math.min(n - 0.001, u));
        const i = Math.floor(clamped);
        const f = clamped - i;
        const s = f * f * (3 - 2 * f);
        return pts[i] * (1 - s) + pts[i + 1] * s;
      };
    };
    const nBroad = makeNoise1D(14);
    const nMed   = makeNoise1D(44);
    const nFine  = makeNoise1D(130);
    const nRing  = makeNoise1D(72);

    for (let y = 0; y < H; y++) {
      const yn = y / H;
      // Gentle natural vertical grain sway
      const drift = Math.sin(yn * 3.1 + 0.5) * 7.5 + Math.cos(yn * 6.8 + 1.9) * 2.8;
      for (let x = 0; x < W; x++) {
        const idx = (y * W + x) * 4;
        const xw = x + drift + Math.sin(x * 0.011 + yn * 2.0) * 5.2;
        const xn = (xw + 40) / (W + 80);
        const broad = nBroad(xn * 13);
        const med = nMed(xn * 42 + Math.sin(yn * 2.4 + xn * 5) * 0.45);
        const fine = nFine(xn * 125 + Math.sin(yn * 4.0) * 0.3);
        // Subtle natural dark annual-ring streaks at irregular spacing
        const ringVal = nRing(xn * 68);
        const streak = ringVal > 0.52 ? Math.pow((ringVal - 0.52) / 0.48, 2.2) : 0;
        const delta = broad * 6.2 + med * 4.4 + fine * 2.1 - streak * 10.5;
        d[idx]     = Math.max(0, Math.min(255, d[idx] + delta * 1.02));
        d[idx + 1] = Math.max(0, Math.min(255, d[idx + 1] + delta * 0.86));
        d[idx + 2] = Math.max(0, Math.min(255, d[idx + 2] + delta * 0.52));
      }
    }
    ctx.putImageData(img, 0, 0);

    // 3. Delicate fine wood pores / vertical silk streaks
    ctx.save();
    for (let i = 0; i < 420; i++) {
      const x = rand() * W;
      const y = rand() * H;
      const len = 18 + rand() * 75;
      const dark = rand() > 0.35;
      ctx.strokeStyle = dark ? "rgba(112, 68, 18, 0.045)" : "rgba(255, 240, 200, 0.055)";
      ctx.lineWidth = 0.6 + rand() * 0.9;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 1.5, y + len);
      ctx.stroke();
    }

    // 4. Subtle satin sheen (top-left warm light, gentle bottom-right depth)
    const sheen = ctx.createRadialGradient(W * 0.22, H * 0.16, 20, W * 0.5, H * 0.5, W * 0.92);
    sheen.addColorStop(0.0, "rgba(255, 246, 218, 0.14)");
    sheen.addColorStop(0.55, "rgba(255, 240, 200, 0.0)");
    sheen.addColorStop(1.0, "rgba(88, 48, 8, 0.11)");
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    try {
      return canvas.toDataURL("image/png");
    } catch (_) {
      return null;
    }
  }

  // ---- Deterministic 12x12 Marble & Glass Chessboard Texture -------------
  // Alternates Carrara pearl-alabaster (light) and mineral slate-blue (dark)
  // marble squares with natural inlaid veins, delicate tile bevels, and a
  // subtle diagonal glass sheen. Only applied in chess-style icon mode.
  function buildMarbleBoardUrl() {
    const N = 12;
    const CW = 60, CH = 64;
    const W = N * CW, H = N * CH;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    // Seeded PRNG (mulberry32)
    let seed = 0x2c9e71b3;
    const rand = () => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };

    // Smooth 2D value noise for organic marble veining
    const G = 28;
    const grid = new Float32Array((G + 1) * (G + 1));
    for (let i = 0; i < grid.length; i++) grid[i] = rand();
    const noise2 = (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y);
      const xf = x - xi, yf = y - yi;
      const sx = xf * xf * (3 - 2 * xf);
      const sy = yf * yf * (3 - 2 * yf);
      const x0 = ((xi % G) + G) % G, x1 = (x0 + 1) % G;
      const y0 = ((yi % G) + G) % G, y1 = (y0 + 1) % G;
      const v00 = grid[y0 * G + x0], v10 = grid[y0 * G + x1];
      const v01 = grid[y1 * G + x0], v11 = grid[y1 * G + x1];
      const a = v00 + (v10 - v00) * sx;
      const b = v01 + (v11 - v01) * sx;
      return a + (b - a) * sy;
    };
    const fbm = (x, y) =>
      noise2(x, y) * 0.56 +
      noise2(x * 2.1 + 7.3, y * 2.1 + 3.1) * 0.29 +
      noise2(x * 4.3 + 13.7, y * 4.3 + 11.2) * 0.15;

    // Per-tile slight random vein phase so each inlaid marble tile feels unique
    const tileOff = [];
    for (let r = 0; r < N; r++) {
      tileOff[r] = [];
      for (let c = 0; c < N; c++) {
        tileOff[r][c] = {
          ox: rand() * 8.0,
          oy: rand() * 8.0,
          tint: (rand() - 0.5) * 4.5,
        };
      }
    }

    const img = ctx.createImageData(W, H);
    const d = img.data;

    for (let y = 0; y < H; y++) {
      const r = Math.min(N - 1, Math.floor(y / CH));
      const ly = (y - r * CH) / CH;
      for (let x = 0; x < W; x++) {
        const c = Math.min(N - 1, Math.floor(x / CW));
        const lx = (x - c * CW) / CW;
        const isLight = (r + c) % 2 === 0;
        const off = tileOff[r][c];

        // Flowing diagonal marble veins via domain-warped fBm
        const ux = lx * 2.3 + off.ox;
        const uy = ly * 2.3 + off.oy;
        const warp = fbm(ux * 1.4, uy * 1.4);
        const veinWave = Math.sin((ux * 1.35 + uy * 0.95 + warp * 3.1) * Math.PI);
        const veinSharp = Math.pow(1 - Math.abs(veinWave), 5.5);
        const cloud = (warp - 0.5) * 2.0;

        let cr, cg, cb;
        if (isLight) {
          // Carrara pearl-alabaster marble
          cr = 229 + off.tint + cloud * 7.5 - veinSharp * 21;
          cg = 233 + off.tint + cloud * 7.0 - veinSharp * 19;
          cb = 238 + off.tint + cloud * 6.5 - veinSharp * 15;
        } else {
          // Polished mineral slate-blue / sea-glass marble
          cr = 109 + off.tint + cloud * 9.0 + veinSharp * 24;
          cg = 131 + off.tint + cloud * 9.5 + veinSharp * 27;
          cb = 152 + off.tint + cloud * 10.0 + veinSharp * 28;
        }

        // Subtle glass-tile inner bevel (micro-highlight top/left, soft shade bottom/right)
        const px = x - c * CW, py = y - r * CH;
        if (px === 0 || py === 0) {
          cr += 10; cg += 11; cb += 13;
        } else if (px === CW - 1 || py === CH - 1) {
          cr -= 9; cg -= 10; cb -= 11;
        }

        const idx = (y * W + x) * 4;
        d[idx]     = Math.max(0, Math.min(255, cr));
        d[idx + 1] = Math.max(0, Math.min(255, cg));
        d[idx + 2] = Math.max(0, Math.min(255, cb));
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);

    // Sweeping translucent glass-like reflection sheen across the board
    ctx.save();
    const glass = ctx.createLinearGradient(0, 0, W * 0.92, H);
    glass.addColorStop(0.0, "rgba(255, 255, 255, 0.16)");
    glass.addColorStop(0.32, "rgba(255, 255, 255, 0.05)");
    glass.addColorStop(0.54, "rgba(255, 255, 255, 0.0)");
    glass.addColorStop(0.74, "rgba(20, 34, 52, 0.05)");
    glass.addColorStop(1.0, "rgba(14, 24, 38, 0.12)");
    ctx.fillStyle = glass;
    ctx.fillRect(0, 0, W, H);

    // Soft glossy diagonal light band (polished glass/marble specular reflection)
    const band = ctx.createLinearGradient(W * 0.05, 0, W * 0.65, H * 0.55);
    band.addColorStop(0.0, "rgba(255, 255, 255, 0.0)");
    band.addColorStop(0.45, "rgba(255, 255, 255, 0.07)");
    band.addColorStop(0.55, "rgba(255, 255, 255, 0.0)");
    ctx.fillStyle = band;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();

    try {
      return canvas.toDataURL("image/png");
    } catch (_) {
      return null;
    }
  }

  // ---- Synthesized Realistic Wooden Shogi Sound Engine -------------------
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.noiseBuf = null;
      this.enabled = readBoolPref("chu-viewer-b-sound", true);
      this.lastPlayMs = 0;
      this._bindUnlock();
    }

    _bindUnlock() {
      const unlock = () => {
        if (!this.enabled) return;
        this._ensure();
        if (this.ctx && this.ctx.state === "suspended") {
          this.ctx.resume().catch(() => {});
        }
      };
      window.addEventListener("pointerdown", unlock, { passive: true });
      window.addEventListener("keydown", unlock, { passive: true });
    }

    _ensure() {
      if (this.ctx) return this.ctx;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        this.ctx = new AC();
        // Pre-generate 0.12s white noise buffer for wooden transient clicks
        const len = Math.floor(this.ctx.sampleRate * 0.12);
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.ctx.sampleRate * 0.018));
        }
        this.noiseBuf = buf;
      } catch (_) {
        this.ctx = null;
      }
      return this.ctx;
    }

    setEnabled(on) {
      this.enabled = !!on;
      writeBoolPref("chu-viewer-b-sound", this.enabled);
      if (this.enabled) {
        const c = this._ensure();
        if (c && c.state === "suspended") c.resume().catch(() => {});
      }
    }

    _canPlay(minGapMs) {
      if (!this.enabled) return false;
      const now = performance.now();
      if (now - this.lastPlayMs < minGapMs) return false;
      const c = this._ensure();
      if (!c || c.state !== "running") return false;
      this.lastPlayMs = now;
      return true;
    }

    _woodTap(t, opts) {
      const c = this.ctx;
      const jitter = 0.96 + Math.random() * 0.08;
      const vol = opts.volume || 0.36;

      // Master gain for this tap
      const out = c.createGain();
      out.gain.setValueAtTime(vol, t);
      out.connect(c.destination);

      // 1. Crisp wooden impact transient (bandpass-filtered noise)
      if (this.noiseBuf) {
        const src = c.createBufferSource();
        src.buffer = this.noiseBuf;
        const bp = c.createBiquadFilter();
        bp.type = "bandpass";
        bp.frequency.setValueAtTime((opts.clickFreq || 2250) * jitter, t);
        bp.Q.setValueAtTime(opts.clickQ || 2.2, t);
        const ng = c.createGain();
        ng.gain.setValueAtTime(opts.clickGain || 0.95, t);
        ng.gain.exponentialRampToValueAtTime(0.001, t + (opts.clickDecay || 0.022));
        src.connect(bp);
        bp.connect(ng);
        ng.connect(out);
        src.start(t);
        src.stop(t + 0.05);
      }

      // 2. Hardwood piece knock resonance (upper-mid damped sine)
      const o1 = c.createOscillator();
      o1.type = "triangle";
      o1.frequency.setValueAtTime((opts.woodFreq || 910) * jitter, t);
      o1.frequency.exponentialRampToValueAtTime((opts.woodFreq || 910) * 0.72 * jitter, t + 0.032);
      const g1 = c.createGain();
      g1.gain.setValueAtTime(opts.woodGain || 0.42, t);
      g1.gain.exponentialRampToValueAtTime(0.001, t + 0.036);
      o1.connect(g1);
      g1.connect(out);
      o1.start(t);
      o1.stop(t + 0.045);

      // 3. Kaya board body thump (warm low-mid wood resonance)
      const o2 = c.createOscillator();
      o2.type = "sine";
      o2.frequency.setValueAtTime((opts.bodyFreq || 310) * jitter, t);
      o2.frequency.exponentialRampToValueAtTime((opts.bodyFreq || 310) * 0.58 * jitter, t + 0.055);
      const g2 = c.createGain();
      g2.gain.setValueAtTime(opts.bodyGain || 0.52, t);
      g2.gain.exponentialRampToValueAtTime(0.001, t + 0.062);
      o2.connect(g2);
      g2.connect(out);
      o2.start(t);
      o2.stop(t + 0.072);
    }

    playMove() {
      if (!this._canPlay(40)) return;
      this._woodTap(this.ctx.currentTime, {
        volume: 0.34,
        clickFreq: 2350,
        clickGain: 0.9,
        woodFreq: 940,
        woodGain: 0.36,
        bodyFreq: 325,
        bodyGain: 0.42,
      });
    }

    playCapture() {
      if (!this._canPlay(35)) return;
      const t = this.ctx.currentTime;
      // Brief subtle pre-clack (koma knocking captured piece) + firmer kaya snap
      this._woodTap(t, {
        volume: 0.22,
        clickFreq: 2900,
        clickDecay: 0.014,
        woodFreq: 1320,
        woodGain: 0.32,
        bodyFreq: 420,
        bodyGain: 0.16,
      });
      this._woodTap(t + 0.016, {
        volume: 0.48,
        clickFreq: 2050,
        clickQ: 1.8,
        clickGain: 1.15,
        clickDecay: 0.028,
        woodFreq: 810,
        woodGain: 0.50,
        bodyFreq: 245,
        bodyGain: 0.68,
      });
    }

    playPromotion() {
      if (!this.enabled) return;
      const c = this._ensure();
      if (!c || c.state !== "running") return;
      const t = c.currentTime;
      // Subtle, dignified wooden flip + warm resonant harmonic accent
      const freqs = [587.33, 880.0]; // D5 -> A5 warm fifth, very soft & short
      freqs.forEach((f, idx) => {
        const start = t + idx * 0.036;
        const osc = c.createOscillator();
        osc.type = "sine";
        osc.frequency.setValueAtTime(f, start);
        const g = c.createGain();
        g.gain.setValueAtTime(0.001, start);
        g.gain.linearRampToValueAtTime(idx === 0 ? 0.11 : 0.09, start + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0008, start + 0.19);
        osc.connect(g);
        g.connect(c.destination);
        osc.start(start);
        osc.stop(start + 0.21);
      });
    }

    playBack() {
      if (!this._canPlay(40)) return;
      this._woodTap(this.ctx.currentTime, {
        volume: 0.24,
        clickFreq: 1950,
        clickGain: 0.72,
        woodFreq: 820,
        woodGain: 0.28,
        bodyFreq: 290,
        bodyGain: 0.34,
      });
    }
  }

  // ---- Handcrafted Beveled Boxwood SVG Pieces ----------------------------
  const TIER_1 = new Set(["k", "n", "q", "+e", "+o", "+x"]);
  const TIER_2 = new Set(["r", "b", "h", "d", "o", "x", "+g", "+f", "+b", "+r", "+h", "+d", "+l", "+a", "+m", "+v", "+t"]);
  const TIER_4 = new Set(["p", "i", "+p"]);
  const DENSE_KANJI = new Set(["麒", "鳳", "獅", "鯨", "鷹", "鷲", "龍", "象", "猪", "鹿", "駒", "銅", "銀", "豹", "竪", "横"]);

  function pieceScale(p) {
    const key = (p.promoted ? "+" : "") + p.code;
    if (TIER_1.has(key)) return 0.96;
    if (TIER_2.has(key)) return 0.92;
    if (TIER_4.has(key)) return 0.84;
    return 0.88;
  }

  function svgEl(tag, attrs) {
    const node = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    }
    return node;
  }

  function createSharedDefsSvg() {
    const svg = svgEl("svg", {
      class: "vb-defs",
      width: 0,
      height: 0,
      "aria-hidden": "true",
      style: "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none",
    });
    const defs = svg.appendChild(svgEl("defs"));

    // Warm ivory boxwood (tsuge) face gradient - normal orientation
    const face = defs.appendChild(svgEl("linearGradient", { id: "vb-face", x1: "15%", y1: "5%", x2: "85%", y2: "95%" }));
    face.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#fef8e5" }));
    face.appendChild(svgEl("stop", { offset: "48%", "stop-color": "#f8e7be" }));
    face.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#ebd194" }));

    // Inverted gradient so 180-deg rotated pieces still catch top-left lighting naturally
    const faceRot = defs.appendChild(svgEl("linearGradient", { id: "vb-face-rot", x1: "85%", y1: "95%", x2: "15%", y2: "5%" }));
    faceRot.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#fef8e5" }));
    faceRot.appendChild(svgEl("stop", { offset: "48%", "stop-color": "#f8e7be" }));
    faceRot.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#ebd194" }));

    // 3D beveled edge/base wood thickness gradient
    const rim = defs.appendChild(svgEl("linearGradient", { id: "vb-rim", x1: "0%", y1: "0%", x2: "100%", y2: "100%" }));
    rim.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#d6b576" }));
    rim.appendChild(svgEl("stop", { offset: "55%", "stop-color": "#b89050" }));
    rim.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#946f34" }));

    const rimRot = defs.appendChild(svgEl("linearGradient", { id: "vb-rim-rot", x1: "100%", y1: "100%", x2: "0%", y2: "0%" }));
    rimRot.appendChild(svgEl("stop", { offset: "0%", "stop-color": "#d6b576" }));
    rimRot.appendChild(svgEl("stop", { offset: "55%", "stop-color": "#b89050" }));
    rimRot.appendChild(svgEl("stop", { offset: "100%", "stop-color": "#946f34" }));

    // Subtle vertical boxwood grain pattern inside piece faces
    const pat = defs.appendChild(svgEl("pattern", {
      id: "vb-pgrain", width: 24, height: 108, patternUnits: "userSpaceOnUse",
    }));
    pat.appendChild(svgEl("path", {
      d: "M3,0 Q4,54 2.5,108 M9,0 Q8,54 10,108 M15,0 Q16.5,54 14.5,108 M21,0 Q20,54 21.5,108",
      fill: "none",
      stroke: "#9e7538",
      "stroke-width": "0.8",
      opacity: "0.14",
    }));
    pat.appendChild(svgEl("path", {
      d: "M6,0 Q5.5,54 6.5,108 M18,0 Q19,54 17.5,108",
      fill: "none",
      stroke: "#fff8e4",
      "stroke-width": "0.7",
      opacity: "0.18",
    }));

    return svg;
  }

  function createPieceNode(p, visualRotated, kanjiMode, helpers) {
    const wrap = document.createElement("div");
    wrap.className = "vb-pc";
    wrap.title = helpers.pieceName(p);

    const svg = svgEl("svg", { viewBox: "0 0 100 108", "aria-hidden": "true" });
    const sc = pieceScale(p);
    const transforms = [`translate(50 54)`, `scale(${sc})`];
    if (visualRotated) transforms.push("rotate(180)");
    transforms.push("translate(-50 -54)");

    const g = svg.appendChild(svgEl("g", { transform: transforms.join(" ") }));

    // 1. 3D beveled wooden outer wedge thickness
    g.appendChild(svgEl("polygon", {
      points: "50,3.5 82.5,15.5 91.5,98.5 88,103.5 12,103.5 8.5,98.5 17.5,15.5",
      fill: visualRotated ? "url(#vb-rim-rot)" : "url(#vb-rim)",
      stroke: "#483014",
      "stroke-width": "1.6",
      "stroke-linejoin": "round",
    }));

    // 2. Top wooden face
    g.appendChild(svgEl("polygon", {
      points: "50,6.5 79.5,17.5 87.5,94.5 12.5,94.5 20.5,17.5",
      fill: visualRotated ? "url(#vb-face-rot)" : "url(#vb-face)",
    }));

    // 3. Subtle vertical wood grain overlay
    g.appendChild(svgEl("polygon", {
      points: "50,6.5 79.5,17.5 87.5,94.5 12.5,94.5 20.5,17.5",
      fill: "url(#vb-pgrain)",
    }));

    // 4. Inner chamfer specular bevel highlight & subtle bottom edge shade
    g.appendChild(svgEl("polyline", {
      points: visualRotated
        ? "87,94 79,18 50,7.5 21,18"
        : "13,94 21,18 50,7.5 79,18",
      fill: "none",
      stroke: "rgba(255, 252, 238, 0.72)",
      "stroke-width": "1.35",
      "stroke-linejoin": "round",
      "stroke-linecap": "round",
    }));
    g.appendChild(svgEl("line", {
      x1: "13.5", y1: "94.2", x2: "86.5", y2: "94.2",
      stroke: "rgba(122, 86, 32, 0.42)",
      "stroke-width": "1.2",
    }));

    // 5. Crisp thin face bevel outline
    g.appendChild(svgEl("polygon", {
      points: "50,6.5 79.5,17.5 87.5,94.5 12.5,94.5 20.5,17.5",
      fill: "none",
      stroke: "rgba(92, 62, 24, 0.32)",
      "stroke-width": "0.9",
      "stroke-linejoin": "round",
    }));

    // 6. Calligraphy Kanji (or English letters when toggled)
    const letter = (p.promoted ? "+" : "") + (p.gote ? p.code : p.code.toUpperCase());
    const glyph = kanjiMode
      ? ((p.promoted ? helpers.PKANJI : helpers.KANJI)[p.code] || letter)
      : letter;

    const fillInk = p.promoted ? "#9f1915" : "#1a120a";
    let fontSize;
    let fontFamily;
    let yPos;
    if (kanjiMode) {
      fontSize = DENSE_KANJI.has(glyph) ? 49 : 53;
      fontFamily = '"Noto Serif CJK JP", "Hiragino Mincho ProN", "Yu Mincho", "BIZ UDMincho", "Noto Serif JP", serif';
      yPos = 59.5;
    } else {
      fontSize = glyph.length > 1 ? 35 : 42;
      fontFamily = 'system-ui, -apple-system, "Segoe UI", sans-serif';
      yPos = 59;
    }

    const txt = svgEl("text", {
      x: "50",
      y: String(yPos),
      "text-anchor": "middle",
      "dominant-baseline": "central",
      fill: fillInk,
      "font-family": fontFamily,
      "font-size": String(fontSize),
      "font-weight": "700",
    });
    txt.textContent = glyph;
    g.appendChild(txt);

    svg.appendChild(g);
    wrap.appendChild(svg);
    return wrap;
  }

  // ---- Easing helpers ----------------------------------------------------
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
  const easeInOutQuad = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

  function readPieceStyle() {
    try {
      const q = new URLSearchParams(location.search).get("pieces");
      if (q === "kanji" || q === "chess" || q === "letters") return q;
    } catch (_) { /* ignore */ }
    try {
      const saved = localStorage.getItem("chu-viewer-b-piece-style");
      if (saved === "kanji" || saved === "chess" || saved === "letters") return saved;
      if (localStorage.getItem("chu-pieces") === "letters") return "letters";
    } catch (_) { /* storage blocked */ }
    return "kanji";
  }

  function writePieceStyle(style) {
    try {
      localStorage.setItem("chu-viewer-b-piece-style", style);
      if (style === "kanji" || style === "letters") {
        localStorage.setItem("chu-pieces", style);
      }
    } catch (_) { /* storage blocked */ }
  }

  // ---- Viewer B Renderer -------------------------------------------------
  let ctx = null;
  let flipped = false;
  let animEnabled = readBoolPref("chu-viewer-b-anim", true);
  let pieceStyle = readPieceStyle();
  let guideBuilt = false;
  const sound = new SoundEngine();

  function makePiece(p, visualRotated, helpers) {
    if (pieceStyle === "chess" && window.ChuChessPieces) {
      return window.ChuChessPieces.createChessPieceNode(p, helpers);
    }
    return createPieceNode(p, visualRotated, pieceStyle === "kanji", helpers);
  }

  let boardColEl = null;
  let slabEl = null;
  let playfieldEl = null;
  let filesEl = null;
  let ranksEl = null;
  let cellsEl = null;
  let overlayEl = null;
  let sqNodes = []; // 12x12 visual [vr][vc]
  let woodTextureUrl = null;
  let marbleTextureUrl = null;

  // Active animation bookkeeping (monotonic token for atomic cancellation)
  let animToken = 0;
  let activeRafs = [];
  let activeTimers = [];

  // Auto-replay state
  let playing = false;
  let replayTimer = null;

  function cancelAnimations() {
    animToken++;
    for (const id of activeRafs) cancelAnimationFrame(id);
    activeRafs = [];
    for (const id of activeTimers) clearTimeout(id);
    activeTimers = [];
    if (overlayEl) overlayEl.replaceChildren();
    // Clean any lingering transient fx nodes on squares
    if (cellsEl) {
      cellsEl.querySelectorAll(".vb-fx").forEach((n) => n.remove());
    }
  }

  function boardToVisual(r, c) {
    return flipped ? [11 - r, 11 - c] : [r, c];
  }
  function visualToBoard(vr, vc) {
    return flipped ? [11 - vr, 11 - vc] : [vr, vc];
  }

  function updateCoords() {
    if (!filesEl || !ranksEl) return;
    filesEl.replaceChildren();
    ranksEl.replaceChildren();
    for (let vc = 0; vc < 12; vc++) {
      const f = flipped ? vc + 1 : 12 - vc;
      const d = document.createElement("div");
      d.className = "vb-coord";
      d.textContent = String(f);
      filesEl.appendChild(d);
    }
    for (let vr = 0; vr < 12; vr++) {
      const r = flipped ? 11 - vr : vr;
      const d = document.createElement("div");
      d.className = "vb-coord";
      d.textContent = ctx.isJa ? ctx.helpers.RANKS_JA[r] : String.fromCharCode(97 + r);
      ranksEl.appendChild(d);
    }
  }

  function buildBoardDom() {
    const board = ctx.boardEl;
    board.replaceChildren();
    board.appendChild(createSharedDefsSvg());
    if (window.ChuChessPieces) {
      board.appendChild(window.ChuChessPieces.createChessDefsSvg());
    }

    const wrap = document.createElement("div");
    wrap.className = "vb-wrap";

    filesEl = document.createElement("div");
    filesEl.className = "vb-files";
    wrap.appendChild(filesEl);

    slabEl = document.createElement("div");
    slabEl.className = "vb-slab";
    woodTextureUrl = buildKayaWoodUrl();
    if (woodTextureUrl) slabEl.style.backgroundImage = `url("${woodTextureUrl}")`;

    playfieldEl = document.createElement("div");
    playfieldEl.className = "vb-playfield";

    // Crisp SVG 12x12 inner grid lines + 4 traditional Chu Shogi hoshi star points
    const gridSvg = svgEl("svg", {
      class: "vb-grid-svg",
      viewBox: "0 0 1200 1284",
      preserveAspectRatio: "none",
      "aria-hidden": "true",
    });
    for (let i = 1; i < 12; i++) {
      const x = i * 100;
      gridSvg.appendChild(svgEl("line", {
        x1: x, y1: 0, x2: x, y2: 1284,
        stroke: "rgba(42, 26, 10, 0.78)",
        "stroke-width": "1.6",
        "vector-effect": "non-scaling-stroke",
      }));
      const y = i * 107;
      gridSvg.appendChild(svgEl("line", {
        x1: 0, y1: y, x2: 1200, y2: y,
        stroke: "rgba(42, 26, 10, 0.78)",
        "stroke-width": "1.6",
        "vector-effect": "non-scaling-stroke",
      }));
    }
    // Chu Shogi hoshi (star points) at the 4 promotion-zone corners: (4,4), (8,4), (4,8), (8,8)
    for (const [cx, cy] of [[400, 428], [800, 428], [400, 856], [800, 856]]) {
      gridSvg.appendChild(svgEl("circle", {
        cx, cy, r: "6.5",
        fill: "#26180a",
      }));
    }
    playfieldEl.appendChild(gridSvg);

    // 12x12 interactive square cells
    cellsEl = document.createElement("div");
    cellsEl.className = "vb-cells";
    sqNodes = [];
    for (let vr = 0; vr < 12; vr++) {
      const rowNodes = [];
      for (let vc = 0; vc < 12; vc++) {
        const sq = document.createElement("div");
        sq.className = "vb-sq";
        sq.addEventListener("click", () => {
          const [r, c] = visualToBoard(vr, vc);
          ctx.actions.onSquare(r, c);
        });
        cellsEl.appendChild(sq);
        rowNodes.push(sq);
      }
      sqNodes.push(rowNodes);
    }
    playfieldEl.appendChild(cellsEl);

    // Animation overlay layer
    overlayEl = document.createElement("div");
    overlayEl.className = "vb-overlay";
    playfieldEl.appendChild(overlayEl);

    slabEl.appendChild(playfieldEl);
    wrap.appendChild(slabEl);

    ranksEl = document.createElement("div");
    ranksEl.className = "vb-ranks" + (ctx.isJa ? " ja" : "");
    wrap.appendChild(ranksEl);

    board.appendChild(wrap);
    updateCoords();
  }

  function renderStaticPosition(rows, hotInfo, sel, hints) {
    for (let vr = 0; vr < 12; vr++) {
      for (let vc = 0; vc < 12; vc++) {
        const [r, c] = visualToBoard(vr, vc);
        const k = r * 12 + c;
        const p = (rows[r] || [])[c] || null;
        const sq = sqNodes[vr][vc];

        let cls = "vb-sq";
        if (p) cls += " has-pc";
        if (hotInfo) {
          if (hotInfo.to === k) cls += " hot-to";
          else if (hotInfo.mid === k) cls += " hot-mid";
          else if (hotInfo.from === k) cls += " hot-from";
        }
        if (sel && sel[0] === r && sel[1] === c) cls += " sel";
        if (hints.has(k)) cls += " hint" + (hints.get(k) ? " capture" : "");
        sq.className = cls;

        if (p) {
          const visualRotated = flipped ? !p.gote : p.gote;
          sq.replaceChildren(makePiece(p, visualRotated, ctx.helpers));
        } else {
          sq.replaceChildren();
        }
      }
    }
  }

  function buildHotInfo(moves, cur) {
    if (cur <= 0 || !moves[cur - 1]) return null;
    const sq = ctx.helpers.squares(moves[cur - 1].usi);
    if (sq.length < 2) return null;
    const from = sq[0][0] * 12 + sq[0][1];
    const to = sq[sq.length - 1][0] * 12 + sq[sq.length - 1][1];
    const mid = sq.length === 3 ? sq[1][0] * 12 + sq[1][1] : -1;
    return { from, mid, to };
  }

  function spawnFx(r, c, kind) {
    const [vr, vc] = boardToVisual(r, c);
    const sq = sqNodes[vr] && sqNodes[vr][vc];
    if (!sq) return;
    const fx = document.createElement("div");
    fx.className = "vb-fx";
    const inner = document.createElement("div");
    inner.className = kind === "promote" ? "vb-fx-promote" : "vb-fx-capture";
    fx.appendChild(inner);
    sq.appendChild(fx);
    const tid = setTimeout(() => fx.remove(), 360);
    activeTimers.push(tid);
  }

  function makeFloater(piece) {
    const visualRotated = flipped ? !piece.gote : piece.gote;
    const floater = document.createElement("div");
    floater.className = "vb-floater";
    floater.appendChild(makePiece(piece, visualRotated, ctx.helpers));
    overlayEl.appendChild(floater);
    return floater;
  }

  function setFloaterTransform(floater, vr, vc, scale, liftYRatio, scaleXMult) {
    const sx = scale * (scaleXMult !== undefined ? scaleXMult : 1);
    const sy = scale;
    const xPct = vc * 100;
    const yPct = (vr + (liftYRatio || 0)) * 100;
    floater.style.transform = `translate3d(${xPct}%, ${yPct}%, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
  }

  function animateLeg(token, floater, fromRC, toRC, durationMs, opts) {
    return new Promise((resolve) => {
      if (token !== animToken) { resolve(false); return; }
      const [vr0, vc0] = boardToVisual(fromRC[0], fromRC[1]);
      const [vr1, vc1] = boardToVisual(toRC[0], toRC[1]);
      const t0 = performance.now();
      let capFired = false;
      let soundFired = false;

      const step = (now) => {
        if (token !== animToken) { resolve(false); return; }
        const raw = Math.min(1, (now - t0) / durationMs);
        const e = opts.easing ? opts.easing(raw) : easeOutCubic(raw);
        const vr = vr0 + (vr1 - vr0) * e;
        const vc = vc0 + (vc1 - vc0) * e;

        const arc = Math.sin(Math.PI * raw);
        const scale = opts.isJump ? (1 + 0.19 * arc) : (1 + 0.065 * arc);
        const liftY = opts.isJump ? (-0.28 * arc) : (-0.06 * arc);
        setFloaterTransform(floater, vr, vc, scale, liftY, 1);

        if (!capFired && raw >= 0.70 && opts.onCaptureMoment) {
          capFired = true;
          opts.onCaptureMoment();
        }
        if (!soundFired && raw >= 0.84 && opts.onSoundMoment) {
          soundFired = true;
          opts.onSoundMoment();
        }

        if (raw < 1) {
          activeRafs.push(requestAnimationFrame(step));
        } else {
          if (!capFired && opts.onCaptureMoment) opts.onCaptureMoment();
          if (!soundFired && opts.onSoundMoment) opts.onSoundMoment();
          resolve(true);
        }
      };
      // Position at start immediately before first frame
      setFloaterTransform(floater, vr0, vc0, 1.02, 0, 1);
      activeRafs.push(requestAnimationFrame(step));
    });
  }

  function animatePromotionFlip(token, floater, atRC, afterPiece) {
    return new Promise((resolve) => {
      if (token !== animToken) { resolve(false); return; }
      const [vr, vc] = boardToVisual(atRC[0], atRC[1]);
      const durationMs = 175;
      const t0 = performance.now();
      let swapped = false;
      spawnFx(atRC[0], atRC[1], "promote");
      sound.playPromotion();

      const step = (now) => {
        if (token !== animToken) { resolve(false); return; }
        const raw = Math.min(1, (now - t0) / durationMs);
        if (raw >= 0.5 && !swapped) {
          swapped = true;
          const visualRotated = flipped ? !afterPiece.gote : afterPiece.gote;
          floater.replaceChildren(makePiece(afterPiece, visualRotated, ctx.helpers));
        }
        // Smooth flip squeeze across X
        const flipScaleX = Math.max(0.06, Math.abs(Math.cos(Math.PI * raw)));
        const popScale = 1 + 0.10 * Math.sin(Math.PI * raw);
        setFloaterTransform(floater, vr, vc, popScale, -0.05 * Math.sin(Math.PI * raw), flipScaleX);

        if (raw < 1) {
          activeRafs.push(requestAnimationFrame(step));
        } else {
          resolve(true);
        }
      };
      activeRafs.push(requestAnimationFrame(step));
    });
  }

  function waitMs(token, ms) {
    return new Promise((resolve) => {
      if (token !== animToken) { resolve(false); return; }
      const tid = setTimeout(() => resolve(token === animToken), ms);
      activeTimers.push(tid);
    });
  }

  function runStepSoundOnly(token, transition) {
    const info = transition.moveInfo;
    if (!info) {
      sound.playMove();
      return;
    }
    if (transition.direction === -1) {
      sound.playBack();
      return;
    }
    if (info.isDoubleCapture) {
      sound.playCapture();
      const tid = setTimeout(() => {
        if (token === animToken) sound.playCapture();
      }, 150);
      activeTimers.push(tid);
      if (info.promoted) {
        const tid2 = setTimeout(() => {
          if (token === animToken) sound.playPromotion();
        }, 230);
        activeTimers.push(tid2);
      }
      return;
    }
    if (info.capturedMid || info.capturedTo) {
      sound.playCapture();
    } else {
      sound.playMove();
    }
    if (info.promoted) {
      const tid = setTimeout(() => {
        if (token === animToken) sound.playPromotion();
      }, 85);
      activeTimers.push(tid);
    }
  }

  async function runForwardAnimation(token, transition) {
    const info = transition.moveInfo;
    if (!info || !info.pieceBefore) return;

    const getCell = (rc) => {
      const [vr, vc] = boardToVisual(rc[0], rc[1]);
      return sqNodes[vr][vc];
    };

    const destCell = getCell(info.to);
    const destPc = destCell.querySelector(".vb-pc");
    if (destPc) destPc.classList.add("vb-hidden");

    // Temporarily display captured pieces so they disappear at exact impact moment
    let capMidNode = null;
    if (info.mid && info.capturedMid) {
      const midCell = getCell(info.mid);
      const visRot = flipped ? !info.capturedMid.gote : info.capturedMid.gote;
      capMidNode = makePiece(info.capturedMid, visRot, ctx.helpers);
      midCell.appendChild(capMidNode);
    }
    let capToNode = null;
    if (info.capturedTo) {
      const visRot = flipped ? !info.capturedTo.gote : info.capturedTo.gote;
      capToNode = makePiece(info.capturedTo, visRot, ctx.helpers);
      destCell.appendChild(capToNode);
    }

    const floater = makeFloater(info.pieceBefore);

    if (info.mid) {
      // Two-step move (Lion double move, double capture, igui, jitto, Falcon/Eagle)
      const ok1 = await animateLeg(token, floater, info.from, info.mid, 165, {
        easing: easeOutCubic,
        isJump: false,
        onCaptureMoment: () => {
          if (capMidNode) {
            capMidNode.classList.add("vb-capturing");
            spawnFx(info.mid[0], info.mid[1], "capture");
          }
        },
        onSoundMoment: () => {
          if (info.capturedMid) sound.playCapture();
          else sound.playMove();
        },
      });
      if (!ok1) return;
      if (capMidNode) capMidNode.remove();

      const okPause = await waitMs(token, 48);
      if (!okPause) return;

      const ok2 = await animateLeg(token, floater, info.mid, info.to, 165, {
        easing: easeOutCubic,
        isJump: false,
        onCaptureMoment: () => {
          if (capToNode) {
            capToNode.classList.add("vb-capturing");
            spawnFx(info.to[0], info.to[1], "capture");
          }
        },
        onSoundMoment: () => {
          if (info.capturedTo) sound.playCapture();
          else sound.playMove();
        },
      });
      if (!ok2) return;
      if (capToNode) capToNode.remove();
    } else {
      // Single-step move (slide, step, or jump)
      const dist = Math.hypot(info.to[0] - info.from[0], info.to[1] - info.from[1]);
      const dur = Math.max(165, Math.min(240, Math.round(158 + dist * 9)));
      const ok = await animateLeg(token, floater, info.from, info.to, dur, {
        easing: info.isJump ? easeInOutQuad : easeOutCubic,
        isJump: info.isJump,
        onCaptureMoment: () => {
          if (capToNode) {
            capToNode.classList.add("vb-capturing");
            spawnFx(info.to[0], info.to[1], "capture");
          }
        },
        onSoundMoment: () => {
          if (info.capturedTo) sound.playCapture();
          else sound.playMove();
        },
      });
      if (!ok) return;
      if (capToNode) capToNode.remove();
    }

    if (info.promoted && info.pieceAfter) {
      const okPromo = await animatePromotionFlip(token, floater, info.to, info.pieceAfter);
      if (!okPromo) return;
    }

    if (token !== animToken) return;
    floater.remove();
    if (destPc) destPc.classList.remove("vb-hidden");
  }

  async function runBackwardAnimation(token, transition) {
    const info = transition.moveInfo;
    if (!info || !info.pieceBefore) return;

    const getCell = (rc) => {
      const [vr, vc] = boardToVisual(rc[0], rc[1]);
      return sqNodes[vr][vc];
    };

    // Board already displays the target (before-move) state!
    // Hide the restored piece at `from` until the reverse floater lands there,
    // and hide any restored captured piece(s) until the floater leaves them.
    const fromCell = getCell(info.from);
    const fromPc = fromCell.querySelector(".vb-pc");
    if (fromPc) fromPc.classList.add("vb-hidden");

    const capToPc = info.capturedTo ? getCell(info.to).querySelector(".vb-pc") : null;
    if (capToPc) capToPc.classList.add("vb-hidden");

    const capMidPc = (info.mid && info.capturedMid) ? getCell(info.mid).querySelector(".vb-pc") : null;
    if (capMidPc) capMidPc.classList.add("vb-hidden");

    // Start floater with the piece as it appeared at `to` (promoted if it had promoted)
    const startPiece = info.pieceAfter || info.pieceBefore;
    const floater = makeFloater(startPiece);

    const revealPiece = (node) => {
      if (!node) return;
      node.classList.remove("vb-hidden");
      node.classList.add("vb-restoring");
    };

    if (info.mid) {
      // Reverse leg 1: to -> mid
      if (capToPc) revealPiece(capToPc);
      const ok1 = await animateLeg(token, floater, info.to, info.mid, 145, {
        easing: easeOutCubic,
        isJump: false,
      });
      if (!ok1) return;

      if (capMidPc) revealPiece(capMidPc);
      const okPause = await waitMs(token, 32);
      if (!okPause) return;

      // Reverse leg 2: mid -> from
      const ok2 = await animateLeg(token, floater, info.mid, info.from, 145, {
        easing: easeOutCubic,
        isJump: false,
        onSoundMoment: () => sound.playBack(),
      });
      if (!ok2) return;
    } else {
      if (capToPc) revealPiece(capToPc);
      const dist = Math.hypot(info.to[0] - info.from[0], info.to[1] - info.from[1]);
      const dur = Math.max(150, Math.min(210, Math.round(145 + dist * 7)));
      const ok = await animateLeg(token, floater, info.to, info.from, dur, {
        easing: easeOutCubic,
        isJump: info.isJump,
        onSoundMoment: () => sound.playBack(),
      });
      if (!ok) return;
    }

    if (token !== animToken) return;
    floater.remove();
    if (fromPc) fromPc.classList.remove("vb-hidden");
  }

  // ---- Crisp monochrome inline SVG toolbar icons -------------------------
  function iconSvg(kind) {
    const svg = svgEl("svg", { class: "ctrl-ico", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" });
    if (kind === "play") {
      svg.appendChild(svgEl("circle", { cx: 12, cy: 12, r: 9.5 }));
      svg.appendChild(svgEl("polygon", { points: "10,8 16.5,12 10,16", fill: "currentColor", stroke: "none" }));
    } else if (kind === "pause") {
      svg.appendChild(svgEl("circle", { cx: 12, cy: 12, r: 9.5 }));
      svg.appendChild(svgEl("rect", { x: 9, y: 8.5, width: 2.3, height: 7, rx: 0.6, fill: "currentColor", stroke: "none" }));
      svg.appendChild(svgEl("rect", { x: 12.7, y: 8.5, width: 2.3, height: 7, rx: 0.6, fill: "currentColor", stroke: "none" }));
    } else if (kind === "flip") {
      svg.appendChild(svgEl("path", { d: "M7 4v16M7 4l-3 3M7 4l3 3M17 20V4M17 20l-3-3M17 20l3-3" }));
    } else if (kind === "sound-on") {
      svg.appendChild(svgEl("polygon", { points: "11,5 6,9 2,9 2,15 6,15 11,19", fill: "currentColor", stroke: "none" }));
      svg.appendChild(svgEl("path", { d: "M15.5 8.5a5 5 0 0 1 0 7" }));
      svg.appendChild(svgEl("path", { d: "M18.8 5.8a9 9 0 0 1 0 12.4" }));
    } else if (kind === "sound-off") {
      svg.appendChild(svgEl("polygon", { points: "11,5 6,9 2,9 2,15 6,15 11,19", fill: "currentColor", stroke: "none" }));
      svg.appendChild(svgEl("line", { x1: 22, y1: 9, x2: 16, y2: 15 }));
      svg.appendChild(svgEl("line", { x1: 16, y1: 9, x2: 22, y2: 15 }));
    } else if (kind === "chess") {
      svg.appendChild(svgEl("path", {
        d: "M7 20h10v-2.2H7V20zm1.2-4c.4-2.5 1.8-4.5 3.4-5.7-.9.2-2.2.7-3 .3-.8-.4-.5-1.9.6-2.9l2.4-2.1-.1-2.1 2.4 1.3c2.5-.1 4.8 1.7 5.2 4.6.4 2.3-.5 4.6-1.3 6.6H8.2z",
        fill: "currentColor",
        stroke: "none",
      }));
    }
    return svg;
  }

  // ---- Auto-replay controls ----------------------------------------------
  function getReplayIntervalMs() {
    const selEl = document.getElementById("speed-select");
    return selEl ? Math.max(160, Number(selEl.value) || 700) : 700;
  }

  function updatePlayButton() {
    const btn = document.getElementById("btn-play");
    if (!btn) return;
    btn.replaceChildren(iconSvg(playing ? "pause" : "play"));
    btn.setAttribute("aria-pressed", playing ? "true" : "false");
    btn.title = playing
      ? (ctx.isJa ? "一時停止" : "pause replay")
      : (ctx.isJa ? "自動再生" : "auto replay");
  }

  function stopReplay() {
    if (!playing) return;
    playing = false;
    if (replayTimer) { clearTimeout(replayTimer); replayTimer = null; }
    updatePlayButton();
  }

  function scheduleNextReplayStep() {
    if (!playing) return;
    const st = ctx.getState();
    if (st.cur >= st.moves.length) {
      stopReplay();
      return;
    }
    const baseMs = getReplayIntervalMs();
    // Give 3-step Lion moves slightly extra breathing room when animating
    const nextMove = st.moves[st.cur];
    const isThreeStep = nextMove && ctx.helpers.squares(nextMove.usi).length === 3;
    const delay = (animEnabled && isThreeStep) ? Math.max(baseMs, 440) : baseMs;

    replayTimer = setTimeout(() => {
      replayTimer = null;
      if (!playing) return;
      const s = ctx.getState();
      if (s.cur >= s.moves.length) {
        stopReplay();
        return;
      }
      ctx.actions.go(s.cur + 1, { animate: true, source: "replay" });
      if (ctx.getState().cur >= s.moves.length) {
        stopReplay();
      } else {
        scheduleNextReplayStep();
      }
    }, delay);
  }

  function toggleReplay() {
    if (playing) {
      stopReplay();
      return;
    }
    const st = ctx.getState();
    if (st.moves.length === 0) return;
    if (st.cur >= st.moves.length) {
      ctx.actions.go(0, { animate: false, source: "replay" });
    }
    playing = true;
    updatePlayButton();
    // Step immediately on start after a brief beat so click feels super responsive
    replayTimer = setTimeout(() => {
      replayTimer = null;
      if (!playing) return;
      const s = ctx.getState();
      if (s.cur < s.moves.length) {
        ctx.actions.go(s.cur + 1, { animate: true, source: "replay" });
        scheduleNextReplayStep();
      } else {
        stopReplay();
      }
    }, 120);
  }

  function toggleFlip() {
    flipped = !flipped;
    if (boardColEl) boardColEl.classList.toggle("flipped", flipped);
    const btn = document.getElementById("btn-flip");
    if (btn) btn.setAttribute("aria-pressed", flipped ? "true" : "false");
    updateCoords();
    ctx.actions.redraw();
  }

  function updateSettingButtons() {
    const flipBtn = document.getElementById("btn-flip");
    if (flipBtn && !flipBtn.firstChild) {
      flipBtn.replaceChildren(iconSvg("flip"));
    }
    const soundBtn = document.getElementById("btn-sound");
    if (soundBtn) {
      soundBtn.replaceChildren(iconSvg(sound.enabled ? "sound-on" : "sound-off"));
      soundBtn.setAttribute("aria-pressed", sound.enabled ? "true" : "false");
    }
    const animBtn = document.getElementById("btn-anim");
    if (animBtn) {
      animBtn.setAttribute("aria-pressed", animEnabled ? "true" : "false");
    }
  }

  function applyBoardSurface() {
    if (!slabEl || !playfieldEl) return;
    if (pieceStyle === "chess") {
      if (!marbleTextureUrl) marbleTextureUrl = buildMarbleBoardUrl();
      slabEl.style.backgroundImage = "";
      playfieldEl.style.backgroundImage = marbleTextureUrl ? `url("${marbleTextureUrl}")` : "";
    } else {
      slabEl.style.backgroundImage = woodTextureUrl ? `url("${woodTextureUrl}")` : "";
      playfieldEl.style.backgroundImage = "";
    }
  }

  function updatePieceStyleUI() {
    const layout = document.querySelector(".game-layout.viewer-b");
    if (layout) layout.classList.toggle("piece-style-chess", pieceStyle === "chess");
    applyBoardSurface();

    document.querySelectorAll("#piece-style [data-piece-style]").forEach((btn) => {
      const style = btn.getAttribute("data-piece-style");
      btn.setAttribute("aria-pressed", style === pieceStyle ? "true" : "false");
      if (style === "chess" && !btn.firstChild) {
        btn.replaceChildren(iconSvg("chess"));
      }
    });
    const guide = document.getElementById("piece-guide");
    if (guide) {
      const show = pieceStyle === "chess" && !!window.ChuChessPieces;
      guide.hidden = !show;
      if (show && !guideBuilt) {
        const body = document.getElementById("piece-guide-body");
        if (body) {
          body.replaceChildren(window.ChuChessPieces.buildLegendContent(ctx.isJa, ctx.helpers));
          guideBuilt = true;
        }
      }
    }
  }

  function setPieceStyle(nextStyle) {
    if (nextStyle !== "kanji" && nextStyle !== "chess" && nextStyle !== "letters") return;
    if (nextStyle === pieceStyle) return;
    pieceStyle = nextStyle;
    writePieceStyle(pieceStyle);
    updatePieceStyleUI();
    ctx.actions.redraw();
  }

  function bindControls() {
    boardColEl = document.querySelector(".game-layout.viewer-b .board-col");
    const playBtn = document.getElementById("btn-play");
    if (playBtn) playBtn.addEventListener("click", toggleReplay);

    const flipBtn = document.getElementById("btn-flip");
    if (flipBtn) flipBtn.addEventListener("click", toggleFlip);

    const soundBtn = document.getElementById("btn-sound");
    if (soundBtn) {
      soundBtn.addEventListener("click", () => {
        sound.setEnabled(!sound.enabled);
        updateSettingButtons();
        if (sound.enabled) sound.playMove();
      });
    }

    const animBtn = document.getElementById("btn-anim");
    if (animBtn) {
      animBtn.addEventListener("click", () => {
        animEnabled = !animEnabled;
        writeBoolPref("chu-viewer-b-anim", animEnabled);
        updateSettingButtons();
      });
    }

    document.querySelectorAll("#piece-style [data-piece-style]").forEach((btn) => {
      btn.addEventListener("click", () => setPieceStyle(btn.getAttribute("data-piece-style")));
    });

    updatePlayButton();
    updateSettingButtons();
    updatePieceStyleUI();
  }

  // ---- Register pluggable renderer with board.js -------------------------
  window.ChuViewerRenderer = {
    init(context) {
      ctx = context;
      buildBoardDom();
      bindControls();
    },

    onUserNavigate() {
      stopReplay();
    },

    onKeyDown(e) {
      if (e.key === " " || e.code === "Space") {
        toggleReplay();
        return true;
      }
      if (e.key === "f" || e.key === "F") {
        toggleFlip();
        return true;
      }
      return false;
    },

    updateSelection(p, moveCount) {
      const info = document.getElementById("sel-info");
      if (!info) return;
      if (!p) {
        info.classList.remove("active");
        info.replaceChildren();
        return;
      }
      info.classList.add("active");
      const preview = document.createElement("span");
      preview.className = "sel-preview" + (p.gote ? "" : " for-sente");
      preview.appendChild(makePiece(p, false, ctx.helpers));

      const side = document.createElement("span");
      side.className = "sel-side";
      if (pieceStyle === "chess") {
        const dot = document.createElement("span");
        dot.className = "sel-dot " + (p.gote ? "gote" : "sente");
        side.appendChild(dot);
      }
      side.appendChild(document.createTextNode(
        ctx.isJa ? (p.gote ? "後手" : "先手") : (p.gote ? "Gote" : "Sente")
      ));

      const name = document.createElement("strong");
      name.className = "sel-name";
      name.textContent = ctx.helpers.pieceShortName ? ctx.helpers.pieceShortName(p) : ctx.helpers.pieceName(p);

      const moves = document.createElement("span");
      moves.className = "sel-moves";
      moves.textContent = ctx.isJa
        ? `移動候補 ${moveCount}`
        : `${moveCount} move${moveCount === 1 ? "" : "s"}`;

      info.replaceChildren(preview, side, name, moves);
    },

    render(transition) {
      cancelAnimations();
      const token = animToken;
      const st = ctx.getState();
      const rows = ctx.helpers.parseBoard(st.positions[st.cur]);
      const hotInfo = buildHotInfo(st.moves, st.cur);

      let hints = new Map();
      let sel = st.sel;
      if (sel) {
        const p = (rows[sel[0]] || [])[sel[1]];
        if (!p) sel = null;
        else hints = new Map(ctx.helpers.genHints(rows, sel[0], sel[1]).map(([r, c]) => [r * 12 + c, !!rows[r][c]]));
      }

      renderStaticPosition(rows, hotInfo, sel, hints);

      if (transition && transition.type === "step") {
        if (!animEnabled) {
          runStepSoundOnly(token, transition);
        } else if (transition.direction === 1) {
          runForwardAnimation(token, transition);
        } else {
          runBackwardAnimation(token, transition);
        }
      }
    },
  };
})();

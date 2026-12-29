(function (global) {
  'use strict';
  var RATE = 24000, HOP = 240, WIN = 600, NFFT = 1024, HALF = NFFT / 2;
  var LEAD_SEC = 0.03, KEEP_SEC = 0.4, TAIL_SEC = 0.12, BUDGET_MS = 5;
  var M = global.LIP_MODEL || null;

  function floats(layer) {
    var bin = atob(layer.b), n = bin.length, out = new Float32Array(n);
    for (var i = 0; i < n; i++) { var v = bin.charCodeAt(i); out[i] = (v > 127 ? v - 256 : v) * layer.s[Math.floor(i / layer.n)]; }
    return out;
  }

  function Features() {
    this.win = new Float32Array(WIN);
    for (var i = 0; i < WIN; i++) this.win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / WIN);
    this.cos = new Float32Array(HALF); this.sin = new Float32Array(HALF);
    for (i = 0; i < HALF; i++) { this.cos[i] = Math.cos(2 * Math.PI * i / NFFT); this.sin[i] = Math.sin(2 * Math.PI * i / NFFT); }
    this.rev = new Uint16Array(NFFT);
    for (i = 0; i < NFFT; i++) { var r = 0; for (var b = 0; b < 10; b++) if (i & (1 << b)) r |= 1 << (9 - b); this.rev[i] = r; }
    this.re = new Float32Array(NFFT); this.im = new Float32Array(NFFT);
    var nb = M.bands, mel = function (f) { return 2595 * Math.log10(1 + f / 700); }, inv = function (m) { return 700 * (Math.pow(10, m / 2595) - 1); };
    this.edges = [];
    for (i = 0; i < nb + 2; i++) this.edges.push(inv(mel(90) + (mel(9000) - mel(90)) * i / (nb + 1)) / RATE * NFFT);
  }
  Features.prototype.logmel = function (get) {
    var re = this.re, im = this.im, i, j, k;
    re.fill(0); im.fill(0);
    for (i = 0; i < WIN; i++) re[this.rev[i]] = get(i) * this.win[i];
    for (var size = 2; size <= NFFT; size <<= 1) {
      var h = size >> 1, step = NFFT / size;
      for (i = 0; i < NFFT; i += size) {
        for (j = i, k = 0; j < i + h; j++, k += step) {
          var a = re[j + h] * this.cos[k] + im[j + h] * this.sin[k], b = im[j + h] * this.cos[k] - re[j + h] * this.sin[k];
          re[j + h] = re[j] - a; im[j + h] = im[j] - b; re[j] += a; im[j] += b;
        }
      }
    }
    var e = this.edges, out = new Float32Array(M.bands);
    for (i = 0; i < M.bands; i++) {
      var s = 0, lo = Math.max(0, Math.ceil(e[i])), hi = Math.min(HALF, Math.floor(e[i + 2]));
      for (k = lo; k <= hi; k++) {
        var w = Math.min((k - e[i]) / (e[i + 1] - e[i]), (e[i + 2] - k) / (e[i + 2] - e[i + 1]));
        if (w > 0) s += w * (re[k] * re[k] + im[k] * im[k]);
      }
      out[i] = Math.log(s + 1e-6);
    }
    return out;
  };

  function Net() {
    this.w = M.layers.map(floats);
    this.sizes = [M.ctx.length * M.bands].concat(M.layers.map(function (l) { return l.n; }));
  }
  Net.prototype.run = function (x) {
    for (var l = 0; l < M.layers.length; l++) {
      var n = this.sizes[l + 1], m = this.sizes[l], w = this.w[l], bias = M.layers[l].bias, y = new Float32Array(n), last = l === M.layers.length - 1;
      for (var j = 0; j < n; j++) y[j] = bias[j];
      for (var i = 0; i < m; i++) { var v = x[i]; if (v) for (j = 0; j < n; j++) y[j] += v * w[i * n + j]; }
      if (!last) for (j = 0; j < n; j++) if (y[j] < 0) y[j] = 0;
      x = y;
    }
    return x;
  };

  function LipSync(ctx) {
    this.ctx = ctx; this.feat = new Features(); this.net = new Net();
    this.level = -1; this.segs = [];
  }
  LipSync.prototype.push = function (samples, at) {
    var s = this.segs[this.segs.length - 1];
    if (!s || Math.abs(s.t0 + s.n / RATE - at) > 0.004) {
      if (s) s.closed = true;
      s = { t0: at, n: 0, parts: [], mel: [], lev: [], out: [], closed: false };
      this.segs.push(s);
    }
    s.parts.push({ from: s.n, d: samples }); s.n += samples.length;
  };
  LipSync.prototype.reset = function () { this.segs = []; };
  LipSync.prototype.frames = function (s) { return Math.max(1, Math.floor(s.n / HOP)); };
  LipSync.prototype.melFrame = function (s, i) {
    var start = i * HOP - WIN / 2, p = 0, parts = s.parts;
    while (p < parts.length - 1 && parts[p + 1].from <= start) p++;
    var v = this.feat.logmel(function (k) {
      var at = start + k;
      if (at < 0 || at >= s.n) return 0;
      while (p < parts.length - 1 && at >= parts[p + 1].from) p++;
      return at < parts[p].from ? 0 : parts[p].d[at - parts[p].from];
    });
    var top = -99;
    for (var b = 0; b < v.length; b++) if (v[b] > top) top = v[b];
    this.level = top > this.level ? top : this.level + (top - this.level) * 0.002;
    s.mel.push(v); s.lev.push(this.level);
  };
  LipSync.prototype.step = function (s, now) {
    var i = s.out.length, total = this.frames(s), look = M.ctx[M.ctx.length - 1];
    if (i >= total) return false;
    var end = s.closed || s.t0 + s.n / RATE < now + 0.15;
    if (!end && (i + look) * HOP + WIN / 2 > s.n) return false;
    while (s.mel.length <= Math.min(i + look, total - 1)) this.melFrame(s, s.mel.length);
    var nb = M.bands, x = new Float32Array(M.ctx.length * nb), lev = s.lev[i], o = 0;
    for (var c = 0; c < M.ctx.length; c++) {
      var f = s.mel[Math.max(0, Math.min(s.mel.length - 1, i + M.ctx[c]))];
      for (var b = 0; b < nb; b++, o++) x[o] = (Math.max(-1.2, Math.min(1.2, (f[b] - lev) / 6 + 1)) - M.mu[o]) / M.sd[o];
    }
    s.out.push(this.net.run(x));
    if (i > 30) s.mel[i - 30] = null;
    return true;
  };
  LipSync.prototype.work = function (budget) {
    var now = this.ctx.currentTime, t = performance.now(), stop = t + (budget || BUDGET_MS);
    while (this.segs.length && this.segs[0].t0 + this.segs[0].n / RATE < now - KEEP_SEC && (this.segs.length > 1 || this.segs[0].closed)) this.segs.shift();
    for (var k = 0; k < this.segs.length; k++) {
      while (this.step(this.segs[k], now)) if (performance.now() > stop) return;
    }
  };
  LipSync.prototype.at = function (t) {
    for (var k = this.segs.length - 1; k >= 0; k--) {
      var s = this.segs[k], x = (t - s.t0) * RATE / HOP;
      if (x < 0) continue;
      if (x > this.frames(s) + TAIL_SEC * RATE / HOP || !s.out.length) return null;
      var i = Math.min(s.out.length - 1, Math.floor(x)), j = Math.min(s.out.length - 1, i + 1), f = Math.max(0, Math.min(1, x - i)), a = s.out[i], b = s.out[j];
      var v = [0, 1, 2, 3].map(function (q) { return a[q] * (1 - f) + b[q] * f; });
      return { open: Math.max(0, Math.min(1, (v[0] - 0.1) * 1.75)), wide: Math.max(-1, Math.min(1, (v[1] - 0.1) * 2)), shut: Math.max(0, Math.min(1, v[2])), bite: Math.max(0, Math.min(1, v[3])) };
    }
    return null;
  };
  LipSync.prototype.now = function () {
    var lag = Math.min(0.35, Math.max(0, this.ctx.outputLatency || this.ctx.baseLatency || 0));
    this.work();
    return this.at(this.ctx.currentTime - lag + LEAD_SEC);
  };

  var FACES = {
    lily: { x: 227.7, y: 264.5 },
    leo: { x: 225.5, y: 259 }
  };
  var BOX = 120, SCALE = 0.68;

  function curve(g, ax, ay, bx, by, cx, cy, dx, dy, line) { if (line) g.lineTo(ax, ay); else g.moveTo(ax, ay); g.bezierCurveTo(bx, by, cx, cy, dx, dy); }

  function drawMouth(g, m) {
    var shut = m.shut > 0.42 ? 1 : m.shut / 0.42, bite = m.bite * (1 - shut);
    var round = Math.max(0, -m.wide), wide = Math.max(0, m.wide);
    var h = Math.max(0, m.open * 46 - 3) * (1 - 0.92 * shut) * (1 - 0.72 * bite);
    if (bite > 0.35) h = Math.max(h, 9);
    var w = (33 + 13 * wide - 17 * round + 5 * m.open) * (1 - 0.06 * shut);
    var smile = 5 * (1 - round) * (1 - 0.6 * m.open) + 2 * wide;
    var top = -4 - h * 0.24, low = top + h, side = -4 - smile + h * 0.16;
    var fat = 1 + 0.55 * round;
    if (h < 3) {
      g.lineCap = 'round';
      g.strokeStyle = '#f0968e'; g.lineWidth = 8 * fat;
      g.beginPath(); curve(g, -w * 0.62, side + 5.5, -w * 0.3, top + 6.5, w * 0.3, top + 6.5, w * 0.62, side + 5.5); g.stroke();
      g.strokeStyle = '#8c302c'; g.lineWidth = 4.2;
      g.beginPath(); curve(g, -w, side, -w * 0.42, top + smile * 0.9 + 1, w * 0.42, top + smile * 0.9 + 1, w, side); g.stroke();
      return;
    }
    var upper = top - h * 0.06, deep = low + h * 0.3;
    function shape() {
      g.beginPath();
      curve(g, -w, side, -w * 0.5, upper, w * 0.5, upper, w, side);
      g.bezierCurveTo(w * (0.8 + 0.2 * round), deep, -w * (0.8 + 0.2 * round), deep, -w, side);
      g.closePath();
    }
    g.lineJoin = 'round'; g.lineCap = 'round';
    shape(); g.strokeStyle = '#e2716c'; g.lineWidth = 9 * fat; g.stroke();
    g.save(); shape(); g.clip();
    g.fillStyle = '#75161f'; g.fillRect(-w - 4, side - 40, 2 * w + 8, h + 90);
    if (h > 12) {
      g.fillStyle = '#e8646c'; g.beginPath();
      g.ellipse(0, low + h * 0.24, w * 0.62, h * 0.46, 0, 0, 2 * Math.PI); g.fill();
    }
    var teeth = Math.min(11, h * 0.42 + 3) * (1 - 0.75 * round);
    if (bite > 0.35) teeth = h + 14;
    if (teeth > 2) {
      g.fillStyle = '#fffaf7'; g.beginPath();
      curve(g, -w, side - 8, -w * 0.5, upper - 8, w * 0.5, upper - 8, w, side - 8);
      g.lineTo(w, side + teeth * 0.35);
      g.bezierCurveTo(w * 0.5, upper + teeth + 4, -w * 0.5, upper + teeth + 4, -w, side + teeth * 0.35);
      g.closePath(); g.fill();
    }
    g.restore();
    g.strokeStyle = '#8c302c'; g.lineWidth = 3.8;
    g.beginPath(); curve(g, -w, side, -w * 0.5, upper, w * 0.5, upper, w, side); g.stroke();
    if (bite > 0.35) {
      g.strokeStyle = '#e2716c'; g.lineWidth = 7;
      g.beginPath(); curve(g, -w * 0.7, side + h * 0.55 + 3, -w * 0.35, low + 4, w * 0.35, low + 4, w * 0.7, side + h * 0.55 + 3); g.stroke();
    }
  }

  function LipFace(host, who, base) {
    var self = this, f = FACES[who] || FACES.lily;
    this.host = host; this.pos = f; this.kind = 'calm'; this.ready = false;
    this.m = { open: 0, wide: 0.2, shut: 0, bite: 0 }; this.last = 0; this.blinkAt = 0; this.sway = 0;
    host.innerHTML = '<div class="lip-in"><img class="lip-img" alt="" draggable="false"><img class="lip-img lip-blink" alt="" draggable="false"><canvas class="lip-mouth"></canvas></div>';
    this.box = host.firstChild; this.img = this.box.children[0]; this.lid = this.box.children[1]; this.cv = this.box.children[2];
    this.srcs = {};
    var kinds = ['calm', 'happy', 'wow', 'care', 'blink'], left = kinds.length;
    kinds.forEach(function (k) {
      var i = new Image();
      self.srcs[k] = base + '_face_' + k + '.webp';
      i.onload = function () { if (!--left) { self.lid.src = self.srcs.blink; self.img.src = self.srcs[self.kind]; self.ready = true; } };
      i.src = self.srcs[k];
    });
    this.cv.style.left = (f.x - BOX / 2) / 4.4 + '%'; this.cv.style.top = (f.y - BOX / 2) / 4.4 + '%'; this.cv.style.width = BOX / 4.4 + '%';
  }
  LipFace.prototype.face = function (kind) {
    if (!this.srcs[kind]) kind = 'calm';
    if (kind === this.kind) return;
    this.kind = kind;
    if (this.ready) this.img.src = this.srcs[kind];
  };
  LipFace.prototype.draw = function (want) {
    var now = performance.now(), dt = Math.min(60, now - this.last) || 16, m = this.m, t = want || { open: 0, wide: 0.2, shut: 0, bite: 0 };
    this.last = now;
    var ease = function (a, b, ms) { return a + (b - a) * (1 - Math.exp(-dt / ms)); };
    m.open = ease(m.open, t.open, want ? 14 : 45); m.wide = ease(m.wide, t.wide, want ? 26 : 60);
    m.shut = ease(m.shut, t.shut, 8); m.bite = ease(m.bite, t.bite, 10);
    var px = Math.max(48, Math.round(this.box.clientWidth * BOX / 440 * (global.devicePixelRatio || 1)));
    if (this.cv.width !== px) { this.cv.width = px; this.cv.height = px; }
    var g = this.cv.getContext('2d'), k = px / BOX;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, px, px);
    g.setTransform(k * SCALE, 0, 0, k * SCALE, px / 2, px / 2);
    drawMouth(g, m);
    if (!this.blinkAt) this.blinkAt = now + 1500 + Math.random() * 2500;
    var blink = this.kind !== 'happy' && now > this.blinkAt && now < this.blinkAt + 130;
    if (now > this.blinkAt + 130) this.blinkAt = now + 2200 + Math.random() * 3200;
    this.lid.style.opacity = blink ? '1' : '0';
    this.sway = ease(this.sway, want ? 1 : 0, 400);
    var s = now / 1000;
    this.box.style.transform = 'scale(1.06) rotate(' + (this.sway * (1.1 * Math.sin(s * 1.7) + 0.7 * Math.sin(s * 2.9))).toFixed(2) + 'deg) translateY(' + (-this.sway * (0.5 + 0.7 * m.open)).toFixed(2) + '%)';
  };

  global.LipSync = LipSync;
  global.LipFace = LipFace;
  global.drawLipMouth = drawMouth;
})(typeof window !== 'undefined' ? window : globalThis);

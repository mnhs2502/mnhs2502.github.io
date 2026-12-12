/* Lab page: interactive pixel benches (spectrum, LDO schematic, receiver chain, FSO link).
   These are pictures you can poke, not calculators. Everything is drawn on small canvases
   and scaled up with crisp pixels. */
(function () {
  'use strict';
  var root = document.documentElement;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!$('[data-lab]')) return;

  /* ---------- palette ---------- */
  var P = {};
  function readPalette() {
    var cs = getComputedStyle(root);
    var g = function (n, fb) { var v = cs.getPropertyValue(n).trim(); return /^#[0-9a-f]{6}$/i.test(v) ? v : fb; };
    P.acc = g('--accent', '#4fe0f0'); P.amb = g('--amber', '#ffb648'); P.fg = g('--fg', '#dbe7f3');
    P.mut = g('--muted', '#93a7bb'); P.line = g('--line', '#22364f'); P.pan = g('--panel', '#0c1420');
    P.bad = '#ff6b6b';
  }
  readPalette();
  if (window.MutationObserver) new MutationObserver(function () { readPalette(); drawAll(); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  /* ---------- tiny drawing kit ---------- */
  var GL = {
    A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111',
    F: '111100110100100', G: '011100101101011', H: '101101111101101', I: '111010010010111', J: '001001001101010',
    K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '110101101101101', O: '010101101101010',
    P: '110101110100100', Q: '010101101111011', R: '110101110101101', S: '011100010001110', T: '111010010010010',
    U: '101101101101111', V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010',
    Z: '111001010100111', '0': '111101101101111', '1': '010110010010111', '2': '110001010100111', '3': '110001010001110',
    '4': '101101111001001', '5': '111100110001110', '6': '011100111101111', '7': '111001010010010', '8': '111101111101111',
    '9': '111101111001110', '+': '000010111010000', '-': '000000111000000', '.': '000000000000010', '/': '001001010100100',
    ':': '000010000010000', '=': '000111000111000', '>': '100010001010100', ' ': '000000000000000'
  };
  function R(c, col, x, y, w, h) { c.fillStyle = col; c.fillRect(Math.round(x), Math.round(y), w, h); }
  function B(c, col, x, y, w, h) { R(c, col, x, y, w, 1); R(c, col, x, y + h - 1, w, 1); R(c, col, x, y, 1, h); R(c, col, x + w - 1, y, 1, h); }
  function L(c, col, x0, y0, x1, y1) {
    var dx = x1 - x0, dy = y1 - y0, n = Math.max(Math.abs(dx), Math.abs(dy)) || 1;
    c.fillStyle = col;
    for (var i = 0; i <= n; i++) c.fillRect(Math.round(x0 + dx * i / n), Math.round(y0 + dy * i / n), 1, 1);
  }
  function T(c, col, s, x, y) {
    c.fillStyle = col; s = String(s).toUpperCase();
    for (var i = 0; i < s.length; i++) {
      var g = GL[s[i]] || GL[' '];
      for (var k = 0; k < 15; k++) if (g[k] === '1') c.fillRect(x + i * 4 + (k % 3), y + Math.floor(k / 3), 1, 1);
    }
  }
  function path(pts) { var d = [0], i; for (i = 1; i < pts.length; i++) d.push(d[i - 1] + Math.abs(pts[i][0] - pts[i - 1][0]) + Math.abs(pts[i][1] - pts[i - 1][1])); return { p: pts, d: d, len: d[d.length - 1] }; }
  function at(pa, s) {
    s = ((s % pa.len) + pa.len) % pa.len;
    for (var i = 1; i < pa.d.length; i++) if (s <= pa.d[i]) {
      var f = (s - pa.d[i - 1]) / ((pa.d[i] - pa.d[i - 1]) || 1);
      return [pa.p[i - 1][0] + (pa.p[i][0] - pa.p[i - 1][0]) * f, pa.p[i - 1][1] + (pa.p[i][1] - pa.p[i - 1][1]) * f];
    }
    return pa.p[pa.p.length - 1];
  }
  function polyline(c, col, pts) { for (var i = 1; i < pts.length; i++) L(c, col, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]); }
  function inside(r, x, y) { return x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3]; }

  /* ---------- bench registry ---------- */
  var benches = [];
  function makeBench(id, W, H, impl) {
    var cv = document.getElementById(id);
    if (!cv) return null;
    cv.width = W; cv.height = H;
    var b = { cv: cv, c: cv.getContext('2d'), W: W, H: H, t: 0, visible: true, sel: null, impl: impl };
    var cap = document.getElementById(id.replace(/Cv$/, 'Cap'));
    b.say = function (txt) { if (cap && cap.textContent !== txt) cap.textContent = txt; };
    b.xy = function (e) { var r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * W, (e.clientY - r.top) / r.height * H]; };
    b.draw = function (dt) { b.c.clearRect(0, 0, W, H); impl.draw(b, dt); };
    if (impl.hits) {
      var pick = function (e, click) {
        var p = b.xy(e), hit = null;
        for (var i = 0; i < impl.hits.length; i++) if (inside(impl.hits[i].r, p[0], p[1])) hit = impl.hits[i];
        if (click || hit) b.sel = hit;
        if (hit) { b.say(hit.name + ': ' + hit.txt); cv.style.cursor = 'pointer'; } else { cv.style.cursor = 'default'; if (click) b.say(impl.hint); }
        if (reduce) b.draw(0);
      };
      cv.addEventListener('pointermove', function (e) { pick(e, false); });
      cv.addEventListener('click', function (e) { pick(e, true); });
      b.say(impl.hint);
    }
    if (window.IntersectionObserver) new IntersectionObserver(function (en) { b.visible = en[0].isIntersecting; }).observe(cv);
    benches.push(b);
    return b;
  }
  function drawAll() { benches.forEach(function (b) { b.draw(0); }); }
  var last = 0;
  function loop(ts) {
    requestAnimationFrame(loop);
    if (document.hidden || ts - last < 33) return;
    var dt = Math.min(0.1, (ts - last) / 1000); last = ts;
    benches.forEach(function (b) { if (b.visible) { b.t += dt; b.draw(dt); } });
  }
  function toggles(group, fn) {
    $$(group).forEach(function (btn) {
      btn.addEventListener('click', function () { fn(btn); if (reduce) drawAll(); });
    });
  }
  function pressOnly(group, btn) { $$(group).forEach(function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); }); }

  /* =========================================================
     1. Spectrum analyzer
     ========================================================= */
  (function () {
    var on = { 24: true, 28: true, 60: true, 100: true }, hold = false, mk = null, holdArr = [];
    var peaks = { 24: [1, 'N257 LOW'], 28: [0.6, 'N261 / 28G'], 60: [0.42, '60G BAND'], 100: [0.72, 'SUB-THZ'] };
    var read = document.getElementById('spCap');
    var b = makeBench('spCv', 160, 80, {
      hint: 'Move over the trace to read a marker. Switch carriers on and off below.',
      draw: function (b) {
        var c = b.c, W = 160, H = 80, top = 4, bot = H - 12, ph = bot - top, t = b.t, x, k;
        B(c, P.line, 0, 0, W, bot + 1);
        for (x = 16; x < W; x += 16) for (k = top + 2; k < bot; k += 4) R(c, P.line, x, k, 1, 1);
        for (k = top + ph / 5; k < bot; k += ph / 5) for (x = 2; x < W; x += 4) R(c, P.line, x, Math.round(k), 1, 1);
        for (x = 0; x <= 100; x += 20) { var px = x / 110 * W; T(c, P.mut, x, Math.round(px) + 2 - (x > 90 ? 4 : 0), bot + 4); }
        var best = 0, bx = 0, prevY = 0, rnd = seed(Math.floor(t * 12));
        if (!holdArr.length) for (x = 0; x < W; x++) holdArr.push(0);
        for (x = 1; x < W - 1; x++) {
          var f = x / W * 110, v = 0.05 + rnd() * 0.04;
          for (var key in peaks) if (on[key]) v += peaks[key][0] * (0.88 + 0.12 * Math.sin(t * 2.2 + +key)) * Math.exp(-Math.pow((f - +key) / 1.3, 2));
          if (hold) holdArr[x] = Math.max(holdArr[x], v); else holdArr[x] = 0;
          if (v > best) { best = v; bx = x; }
          var y = Math.round(bot - 1 - v * (ph - 6));
          var yp = x > 1 ? prevY : y; R(c, P.acc, x, Math.min(y, yp), 1, Math.abs(y - yp) + 2); prevY = y;
          if (hold) R(c, P.mut, x, Math.round(bot - 1 - holdArr[x] * (ph - 6)), 1, 1);
        }
        var m = mk === null ? bx : mk, fm = m / W * 110, vm = 0.05, kk;
        for (kk in peaks) if (on[kk]) vm += peaks[kk][0] * Math.exp(-Math.pow((fm - +kk) / 1.3, 2));
        R(c, P.amb, m, top, 1, ph);
        R(c, P.amb, m - 1, Math.round(bot - 3 - Math.min(vm, 1.1) * (ph - 6)), 3, 3);
        var near = null;
        for (kk in peaks) if (on[kk] && Math.abs(fm - +kk) < 2.5) near = peaks[kk][1];
        if (read) { var s = 'MARKER ' + fm.toFixed(1) + ' GHZ   ' + (-70 + Math.min(vm, 1.1) * 50).toFixed(0) + ' DBM' + (near ? '   ' + near : '') + '   (illustrative trace)'; if (read.textContent !== s) read.textContent = s; }
      }
    });
    if (!b) return;
    b.cv.addEventListener('pointermove', function (e) { mk = Math.max(1, Math.min(158, Math.round(b.xy(e)[0]))); if (reduce) b.draw(0); });
    b.cv.addEventListener('pointerleave', function () { mk = null; });
    toggles('[data-sp]', function (btn) {
      var k = btn.getAttribute('data-sp');
      if (k === 'hold') { hold = !hold; btn.setAttribute('aria-pressed', String(hold)); holdArr = []; return; }
      on[k] = !on[k]; btn.setAttribute('aria-pressed', String(on[k]));
    });
  })();
  function seed(s) { s = (s * 2654435761) >>> 0 || 1; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  /* =========================================================
     2. LDO schematic
     ========================================================= */
  (function () {
    var load = 0.5, target = 0.5, dev = 0, vel = 0, trace = [], tick = 0, pulse = 0;
    var mainP = path([[100, 10], [100, 52], [176, 52], [176, 96]]);
    var fbP = path([[124, 71], [36, 71], [36, 40], [44, 40]]);
    var gateP = path([[66, 33], [94, 33]]);
    var hits = [
      { r: [66, 6, 46, 8], name: 'VIN', txt: 'the input supply, for example a battery or a 1.8 V rail. Everything the load draws comes from here.' },
      { r: [92, 18, 16, 30], name: 'PASS DEVICE', txt: 'a large PMOS used as a variable resistor between VIN and VOUT. The amplifier moves its gate to keep VOUT steady.' },
      { r: [42, 18, 26, 30], name: 'ERROR AMPLIFIER', txt: 'compares the reference with a fraction of VOUT and drives the pass-device gate. Its gain sets how well the output holds when the load changes.' },
      { r: [4, 18, 28, 16], name: 'VREF', txt: 'a stable reference voltage, usually from a bandgap. The output is regulated until the feedback node equals this.' },
      { r: [116, 54, 16, 36], name: 'FEEDBACK DIVIDER', txt: 'two resistors that scale VOUT down so the amplifier can compare it with VREF. The ratio sets the output voltage.' },
      { r: [142, 62, 16, 14], name: 'OUTPUT CAPACITOR', txt: 'supplies charge during a fast load step, before the loop can react. It also affects stability.' },
      { r: [158, 54, 26, 28], name: 'LOAD', txt: 'the circuit being powered. Pick a different load below and watch the current and the VOUT trace.' },
      { r: [108, 44, 44, 8], name: 'VOUT', txt: 'the regulated output. A load step makes it dip and recover. This is the load regulation behaviour you measure in simulation.' },
      { r: [6, 80, 78, 26], name: 'VOUT TRACE', txt: 'a sketch of how VOUT reacts to a load change: a small dip, then recovery. Illustration only, not simulation data.' }
    ];
    var b = makeBench('ldoSchCv', 192, 108, {
      hint: 'Hover or tap any part to see what it does. Change the load below and watch the current.',
      hits: hits,
      draw: function (b, dt) {
        var c = b.c, t = b.t, i, p;
        if (dt) {
          if (pulse > 0) { pulse -= dt; if (pulse <= 0) target = 0.3; }
          var nl = load + (target - load) * Math.min(1, dt * 6);
          vel += -(nl - load) * 45; load = nl;
          var w = 7, z = 0.32;
          var acc = -w * w * dev - 2 * z * w * vel; vel += acc * dt; dev += vel * dt;
          tick += dt; if (tick > 0.05) { tick = 0; trace.push(dev); if (trace.length > 72) trace.shift(); }
        }
        var sel = b.sel ? b.sel.name : '';
        /* wires */
        polyline(c, P.mut, [[70, 10], [110, 10]]);
        polyline(c, P.mut, [[100, 10], [100, 20]]); polyline(c, P.mut, [[100, 46], [100, 52]]);
        polyline(c, P.mut, [[100, 52], [176, 52], [176, 54]]); polyline(c, P.mut, [[176, 82], [176, 96]]);
        polyline(c, P.mut, [[124, 52], [124, 56]]); polyline(c, P.mut, [[124, 68], [124, 74]]); polyline(c, P.mut, [[124, 88], [124, 96]]);
        polyline(c, P.mut, [[150, 52], [150, 66]]); polyline(c, P.mut, [[150, 70], [150, 96]]);
        polyline(c, P.mut, [[90, 96], [182, 96]]);
        polyline(c, P.mut, [[30, 26], [44, 26]]); polyline(c, P.mut, [[66, 33], [94, 33]]);
        polyline(c, P.mut, [[124, 71], [36, 71], [36, 40], [44, 40]]);
        /* parts */
        R(c, P.pan, 4, 18, 28, 16); B(c, P.line, 4, 18, 28, 16); T(c, P.fg, 'VREF', 8, 24);
        L(c, P.fg, 44, 20, 44, 46); L(c, P.fg, 44, 20, 66, 33); L(c, P.fg, 44, 46, 66, 33);
        T(c, P.acc, '+', 46, 24); T(c, P.acc, '-', 46, 38);
        R(c, P.pan, 94, 20, 12, 26); B(c, P.fg, 94, 20, 12, 26); R(c, P.fg, 94, 30, 2, 6);
        L(c, P.fg, 100, 20, 100, 24); T(c, P.mut, 'PASS', 109, 30);
        B(c, P.fg, 121, 56, 6, 12); B(c, P.fg, 121, 74, 6, 14); T(c, P.mut, 'R1', 129, 60); T(c, P.mut, 'R2', 129, 78);
        R(c, P.fg, 144, 66, 12, 1); R(c, P.fg, 144, 70, 12, 1); T(c, P.mut, 'C', 153, 66);
        R(c, P.pan, 160, 56, 22, 24); B(c, P.fg, 160, 56, 22, 24); T(c, P.fg, 'LOAD', 163, 58);
        T(c, P.mut, 'VIN', 70, 2); T(c, P.mut, 'VOUT', 110, 46); T(c, P.mut, 'GND', 90, 99);
        R(c, P.pan, 6, 80, 78, 26); B(c, P.line, 6, 80, 78, 26); T(c, P.mut, 'VOUT', 9, 83);
        for (i = 0; i < trace.length; i++) R(c, P.acc, 12 + i, Math.max(84, Math.min(103, Math.round(95 + trace[i] * 1.6))), 1, 1);
        L(c, P.line, 12, 95, 84, 95);
        /* load current dots (more dots and faster for a heavier load) */
        var n = Math.round(3 + load * 14), sp = 18 + load * 60, gap = mainP.len / n;
        for (i = 0; i < n; i++) { p = at(mainP, t * sp + i * gap); R(c, P.amb, p[0] - 0, p[1] - 0, 2, 2); }
        for (i = 0; i < 4; i++) { p = at(fbP, t * 26 + i * fbP.len / 4); R(c, P.acc, p[0], p[1], 2, 2); }
        for (i = 0; i < 3; i++) { p = at(gateP, t * 20 + i * gateP.len / 3); R(c, P.fg, p[0], p[1], 1, 1); }
        T(c, P.amb, (load * 5).toFixed(0) + ' MA', 164, 70);
        for (i = 0; i < hits.length; i++) if (hits[i].name === sel) B(c, P.amb, hits[i].r[0], hits[i].r[1], hits[i].r[2], hits[i].r[3]);
      }
    });
    if (!b) return;
    toggles('[data-ldo]', function (btn) {
      var v = btn.getAttribute('data-ldo');
      pressOnly('[data-ldo]', btn);
      if (v === 'pulse') { target = 0.95; pulse = 0.9; } else target = +v;
    });
  })();

  /* =========================================================
     3. Receiver chain
     ========================================================= */
  (function () {
    var lna = true, lo = true, lv = { s: [0.18, 0.55, 0.5, 0.5], n: [0.05, 0.09, 0.2, 0.12] };
    var blocks = [
      { r: [4, 26, 20, 22], name: 'ANTENNA', txt: 'collects a very weak signal, often tens of dB below a milliwatt. At mmWave the array is steered toward the user.' },
      { r: [36, 26, 24, 22], name: 'LNA', txt: 'low-noise amplifier. It boosts the signal first so that noise added later matters less. Switch it off below to see what is lost.' },
      { r: [80, 26, 24, 22], name: 'MIXER', txt: 'multiplies the signal by the local oscillator to move it down to a lower frequency. No oscillator, no output.' },
      { r: [120, 26, 24, 22], name: 'FILTER', txt: 'keeps the wanted channel and removes noise and neighbours outside it.' },
      { r: [160, 26, 24, 22], name: 'ADC', txt: 'turns the analog signal into digital bits. A clean signal gives clean bits, a noisy one gives errors.' },
      { r: [80, 60, 24, 16], name: 'LO', txt: 'local oscillator, usually a PLL or VCO. It provides the reference tone for the mixer.' }
    ];
    var segs = [[24, 36], [60, 80], [104, 120], [144, 160]];
    var b = makeBench('rxCv', 192, 84, {
      hint: 'Tap a block to see what it does. Switch the LNA or the oscillator off and watch the signal and noise bars.',
      hits: blocks,
      draw: function (b, dt) {
        var c = b.c, t = b.t, i, j, sel = b.sel ? b.sel.name : '';
        var S = [0.18, lna ? 0.55 : 0.18, 0, 0], N = [0.05, lna ? 0.09 : 0.05, 0, 0];
        S[2] = lo ? S[1] * 0.9 : 0; N[2] = lo ? N[1] + 0.12 : 0.05;
        S[3] = S[2]; N[3] = N[2] * 0.6;
        var k = dt ? Math.min(1, dt * 5) : 1;
        for (i = 0; i < 4; i++) { lv.s[i] += (S[i] - lv.s[i]) * k; lv.n[i] += (N[i] - lv.n[i]) * k; }
        /* wires */
        for (i = 0; i < 4; i++) { L(c, P.mut, segs[i][0], 36, segs[i][1], 36); }
        L(c, P.mut, 92, 60, 92, 57); L(c, P.mut, 92, 48, 92, 51); L(c, P.mut, 144 + 0, 36, 160, 36);
        /* blocks */
        var names = ['ANT', 'LNA', 'MIXER', 'FILTER', 'ADC'];
        for (i = 0; i < 5; i++) { var r = blocks[i].r; R(c, P.pan, r[0], r[1], r[2], r[3]); B(c, P.fg, r[0], r[1], r[2], r[3]); T(c, P.mut, names[i], r[0] + Math.round((r[2] - names[i].length * 4 + 1) / 2), 52); }
        /* antenna glyph */
        L(c, P.fg, 14, 46, 14, 34); L(c, P.fg, 14, 34, 8, 29); L(c, P.fg, 14, 34, 20, 29);
        /* LNA glyph */
        var lc = lna ? P.acc : P.mut; L(c, lc, 42, 31, 42, 43); L(c, lc, 42, 31, 54, 37); L(c, lc, 42, 43, 54, 37);
        if (!lna) { L(c, P.bad, 40, 30, 56, 44); }
        /* mixer glyph */
        L(c, P.fg, 86, 31, 98, 43); L(c, P.fg, 98, 31, 86, 43);
        /* filter glyph */
        L(c, P.fg, 124, 40, 128, 40); L(c, P.fg, 128, 40, 130, 31); L(c, P.fg, 130, 31, 134, 31); L(c, P.fg, 134, 31, 136, 40); L(c, P.fg, 136, 40, 140, 40);
        /* ADC glyph */
        for (i = 0; i < 4; i++) R(c, P.fg, 164 + i * 4, 41 - i * 3, 4, 1), R(c, P.fg, 167 + i * 4, 38 - i * 3, 1, 3);
        /* LO */
        R(c, P.pan, 80, 60, 24, 16); B(c, lo ? P.acc : P.line, 80, 60, 24, 16); T(c, P.mut, 'LO', 84, 66);
        for (i = 0; i < 10; i++) R(c, lo ? P.acc : P.mut, 90 + i, Math.round(69 + (lo ? Math.sin(i * 0.9 + t * 6) * 2 : 0)), 1, 1);
        /* level bars above each junction */
        var jx = [28, 68, 112, 152];
        for (i = 0; i < 4; i++) {
          var sh = Math.round(lv.s[i] * 22), nh = Math.round(lv.n[i] * 22);
          R(c, P.amb, jx[i] - 3, 22 - sh, 3, sh); R(c, P.mut, jx[i] + 1, 22 - nh, 3, nh);
          R(c, P.line, jx[i] - 4, 23, 9, 1);
        }
        T(c, P.amb, 'SIGNAL', 4, 2); T(c, P.mut, 'NOISE', 34, 2);
        /* signal dots and noise speckle on each wire */
        var rnd = seed(Math.floor(t * 14));
        for (i = 0; i < 4; i++) {
          var a = segs[i][0], z = segs[i][1], len = z - a, nd = Math.round(lv.s[i] * 7);
          for (j = 0; j < nd; j++) R(c, P.amb, a + ((t * 30 + j * len / Math.max(1, nd)) % len), 35, 2, 2);
          var nn = Math.round(lv.n[i] * 26);
          for (j = 0; j < nn; j++) R(c, P.mut, a + rnd() * len, 31 + Math.round(rnd() * 10), 1, 1);
        }
        /* ADC output bits */
        var ratio = lv.s[3] / (lv.n[3] + 0.001), clean = ratio > 2.5, bits = '', bk = seed(Math.floor(t * 4) + 7);
        for (i = 0; i < 6; i++) bits += clean ? '101101'[i] : (bk() > 0.5 ? '1' : '0');
        R(c, P.pan, 156, 60, 32, 16); B(c, P.line, 156, 60, 32, 16);
        T(c, clean ? P.acc : P.mut, lv.s[3] < 0.02 ? 'NONE' : bits.slice(0, 6) === '' ? '' : bits.slice(0, 7), 158, 63);
        T(c, lv.s[3] < 0.02 ? P.bad : clean ? P.acc : P.amb, lv.s[3] < 0.02 ? 'NO SIGNAL' : clean ? 'CLEAN' : 'NOISY', 158, 70);
        for (i = 0; i < blocks.length; i++) if (blocks[i].name === sel) B(c, P.amb, blocks[i].r[0] - 1, blocks[i].r[1] - 1, blocks[i].r[2] + 2, blocks[i].r[3] + 2);
      }
    });
    if (!b) return;
    toggles('[data-rx]', function (btn) {
      var k = btn.getAttribute('data-rx');
      if (k === 'lna') lna = !lna; else lo = !lo;
      btn.setAttribute('aria-pressed', String(k === 'lna' ? lna : lo));
    });
  })();

  /* =========================================================
     4. FSO link
     ========================================================= */
  (function () {
    var wx = 'clear', tilt = 0, ph = [], rain = [], arrived = [], rate = 80, acc = 0;
    var TX = [30, 56], RXX = 160, RXY = 56;
    var hits = [
      { r: [6, 38, 24, 42], name: 'TRANSMITTER', txt: 'a laser or LED and a small telescope. It sends the data as a narrow beam of light, with no cable between the two sides.' },
      { r: [160, 38, 26, 42], name: 'RECEIVER', txt: 'a lens that gathers the light onto a photodiode. The more photons arrive, the stronger the link.' }
    ];
    var b = makeBench('fsoCv', 192, 96, {
      hint: 'Choose the weather and tilt the transmitter. Watch how many photons reach the receiver.',
      hits: hits,
      draw: function (b, dt) {
        var c = b.c, t = b.t, i, p, sel = b.sel ? b.sel.name : '';
        var rnd = seed(Math.floor(t * 10) + 3);
        /* stars and ground */
        for (i = 0; i < 14; i++) R(c, P.line, (i * 37 + 11) % 190, (i * 13 + 3) % 22, 1, 1);
        L(c, P.line, 0, 84, 192, 84);
        /* buildings */
        function bld(x, w, h, tag) {
          R(c, P.pan, x, 84 - h, w, h); B(c, P.fg, x, 84 - h, w, h);
          for (var wy = 84 - h + 5; wy < 80; wy += 8) for (var wx2 = x + 4; wx2 < x + w - 4; wx2 += 6) R(c, P.line, wx2, wy, 2, 3);
          T(c, P.mut, tag, x + 4, 87);
        }
        bld(6, 24, 42, 'TX'); bld(160, 26, 42, 'RX'); bld(70, 14, 18, ''); bld(120, 14, 26, '');
        /* telescope and aperture */
        R(c, P.fg, 30, 54, 3, 4); R(c, P.fg, 157, 52, 3, 8);
        /* weather */
        var haze = wx === 'fog' ? 90 : wx === 'rain' ? 12 : 0;
        for (i = 0; i < haze; i++) R(c, P.mut, 34 + rnd() * 122, 30 + rnd() * 52, 1, 1);
        if (wx === 'rain') {
          if (dt) { for (i = 0; i < 3; i++) rain.push([34 + Math.random() * 122, 0]); }
          for (i = rain.length - 1; i >= 0; i--) { rain[i][1] += dt * 90; if (rain[i][1] > 84) rain.splice(i, 1); else { R(c, P.acc, rain[i][0], rain[i][1], 1, 3); } }
        } else rain.length = 0;
        /* photons */
        var ang = tilt * Math.PI / 180, wander = wx === 'turb' ? 1 : 0;
        if (dt) {
          for (i = 0; i < 3; i++) ph.push({ x: 33, y: TX[1] + (Math.random() - 0.5) * 2, a: ang + (Math.random() - 0.5) * 0.045, life: 0, dead: 0 });
          for (i = ph.length - 1; i >= 0; i--) {
            var q = ph[i], dx = 75 * dt;
            if (q.dead) { q.dead -= dt; q.y += (Math.random() - 0.5) * 2; if (q.dead <= 0) ph.splice(i, 1); continue; }
            q.x += dx; q.y += Math.tan(q.a) * dx;
            if (wx === 'fog' && Math.random() < 0.05) { q.dead = 0.25; }
            if (wx === 'rain' && Math.random() < 0.014) { ph.splice(i, 1); continue; }
            if (q.x >= RXX - 1) {
              var yy = q.y + (wander ? 4 * Math.sin(t * 3 + 2) + 2 * Math.sin(t * 7.3) : 0);
              if (Math.abs(yy - RXY) <= 7) arrived.push(t);
              ph.splice(i, 1);
            }
          }
        }
        while (arrived.length && arrived[0] < t - 1) arrived.shift();
        rate += (arrived.length - rate) * (dt ? Math.min(1, dt * 4) : 0);
        var lvl = Math.min(1, rate / 62);
        for (i = 0; i < ph.length; i++) {
          p = ph[i];
          var wy = p.y + (wander ? 4 * Math.sin(t * 3 + p.x * 0.05) + 2 * Math.sin(t * 7.3 + p.x * 0.11) : 0);
          R(c, p.dead ? P.mut : P.amb, p.x, wy, p.dead ? 1 : 2, p.dead ? 1 : 1);
        }
        /* receiver readout */
        var state = lvl > 0.6 ? 'LINK UP' : lvl > 0.25 ? 'WEAK' : 'LOST', scol = lvl > 0.6 ? P.acc : lvl > 0.25 ? P.amb : P.bad;
        R(c, P.pan, 138, 4, 50, 22); B(c, P.line, 138, 4, 50, 22);
        T(c, scol, state, 142, 8);
        R(c, P.line, 142, 17, 42, 5); R(c, scol, 143, 18, Math.round(40 * lvl), 3);
        if (lvl > 0.25) for (i = 0; i < 3; i++) R(c, scol, 154 + i * 4, 52 - i * 2 - 0, 1, 1);
        T(c, P.mut, wx === 'clear' ? 'CLEAR' : wx === 'fog' ? 'FOG' : wx === 'rain' ? 'RAIN' : 'TURBULENCE', 8, 4);
        for (i = 0; i < hits.length; i++) if (hits[i].name === sel) B(c, P.amb, hits[i].r[0], hits[i].r[1], hits[i].r[2], hits[i].r[3]);
      }
    });
    if (!b) return;
    toggles('[data-fso]', function (btn) { wx = btn.getAttribute('data-fso'); pressOnly('[data-fso]', btn); ph.length = 0; arrived.length = 0; });
    var tl = document.getElementById('fsoTilt');
    if (tl) tl.addEventListener('input', function () { tilt = +tl.value; var o = document.getElementById('fsoTiltOut'); if (o) o.textContent = (tilt > 0 ? '+' : '') + tilt + '°'; ph.length = 0; arrived.length = 0; });
  })();

  /* ---------- start ---------- */
  drawAll();
  if (!reduce) requestAnimationFrame(loop);
})();

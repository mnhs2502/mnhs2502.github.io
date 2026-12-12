/* Pixel background scenes tied to the research topics.
   array   : a metasurface whose beam steers toward the cursor
   waves   : radio wavefronts from drifting emitters (channels)
   circuit : pulses travelling along PCB-style traces (analog and RFIC)
   beam    : laser beams through turbulent air (free-space optics)
   Colours come from the site's CSS variables, so every theme works. */
(function () {
  'use strict';
  var PX = 4, FPS = 20;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function hexOr(v, fb) { var m = /^#?([0-9a-f]{6})$/i.exec((v || '').trim()); return m ? '#' + m[1] : fb; }
  function lumOf(h) {
    var r = parseInt(h.substr(1, 2), 16) / 255, g = parseInt(h.substr(3, 2), 16) / 255, b = parseInt(h.substr(5, 2), 16) / 255;
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  function seeded(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  /* ---------- scenes ---------- */
  var scenes = {};

  scenes.array = function (S, c) {
    var w = S.w, h = S.h, step = 9;
    var live = performance.now() - S.ptr.at < 4000;
    var target = live ? Math.atan2(S.ptr.y - h / 2, S.ptr.x - w / 2) : 0.5 + 0.7 * Math.sin(S.t * 0.04);
    if (S.ang === null) S.ang = target;
    var d = Math.atan2(Math.sin(target - S.ang), Math.cos(target - S.ang));
    S.ang += d * 0.015;
    var ca = Math.cos(S.ang), sa = Math.sin(S.ang), k = 0.5;
    var ox = (w % step) / 2, oy = (h % step) / 2;
    for (var y = oy; y < h; y += step) {
      for (var x = ox; x < w; x += step) {
        var v = (Math.sin(k * (x * ca + y * sa) - S.t * 0.3) + 1) / 2;
        var xi = Math.round(x), yi = Math.round(y);
        if (v > 0.82) {
          c.globalAlpha = S.base;
          c.fillStyle = (v > 0.97 && (xi * 3 + yi * 7) % 5 === 0) ? S.amb : S.acc;
          c.fillRect(xi - 1, yi - 1, 3, 3);
        } else if (v > 0.5) {
          c.globalAlpha = S.base * 0.55; c.fillStyle = S.acc; c.fillRect(xi, yi, 2, 2);
        } else {
          c.globalAlpha = S.base * 0.3; c.fillStyle = S.acc; c.fillRect(xi, yi, 1, 1);
        }
      }
    }
  };

  scenes.waves = function (S, c) {
    var w = S.w, h = S.h, t = S.t;
    var maxR = Math.min(w, h) * 0.6, gap = 16;
    var em = [[0.12, 0.22], [0.9, 0.72], [0.55, 1.0]];
    for (var i = 0; i < em.length; i++) {
      var ex = (em[i][0] + 0.04 * Math.sin(t * 0.05 + i * 2)) * w, ey = (em[i][1] + 0.03 * Math.cos(t * 0.04 + i)) * h;
      c.globalAlpha = S.base * 1.3; c.fillStyle = S.amb; c.fillRect(Math.round(ex) - 1, Math.round(ey) - 1, 3, 3);
      var n = Math.ceil(maxR / gap);
      for (var k = 0; k < n; k++) {
        var r = (t * 9 + k * gap) % maxR;
        var a = (1 - r / maxR) * S.base * 1.6;
        if (a < 0.02 || r < 3) continue;
        c.globalAlpha = Math.min(0.85, a); c.fillStyle = S.acc;
        var steps = Math.floor(r * 6);
        for (var s = 0; s < steps; s++) {
          if ((s >> 3) & 1) continue;
          var th = s / steps * 6.2832;
          c.fillRect(Math.round(ex + r * Math.cos(th)), Math.round(ey + r * Math.sin(th)), 1, 1);
        }
      }
    }
  };

  var DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
  function buildCircuit(S) {
    var r = seeded(1234 + S.w * 7 + S.h), g = 8, W = Math.floor(S.w / g), H = Math.floor(S.h / g);
    var n = Math.max(8, Math.round(W * H / 70)), traces = [];
    for (var i = 0; i < n; i++) {
      var gx = Math.floor(r() * W), gy = Math.floor(r() * H), dir = Math.floor(r() * 4);
      var pts = [[gx * g, gy * g]], segs = 5 + Math.floor(r() * 7);
      for (var s = 0; s < segs; s++) {
        var len = 2 + Math.floor(r() * 5);
        var nx = Math.max(0, Math.min(W, gx + DX[dir] * len)), ny = Math.max(0, Math.min(H, gy + DY[dir] * len));
        if (nx !== gx || ny !== gy) { pts.push([nx * g, ny * g]); gx = nx; gy = ny; }
        dir = (dir + (r() < 0.5 ? 1 : 3)) % 4;
      }
      if (pts.length < 3) continue;
      var cum = [0];
      for (var j = 1; j < pts.length; j++) cum.push(cum[j - 1] + Math.abs(pts[j][0] - pts[j - 1][0]) + Math.abs(pts[j][1] - pts[j - 1][1]));
      traces.push({ pts: pts, cum: cum, total: cum[cum.length - 1], off: r() * cum[cum.length - 1], sp: 9 + r() * 13 });
    }
    var layer = document.createElement('canvas'); layer.width = S.w; layer.height = S.h;
    var lc = layer.getContext('2d'); lc.fillStyle = S.acc; lc.globalAlpha = S.base * 0.4;
    traces.forEach(function (tr) {
      for (var j = 1; j < tr.pts.length; j++) {
        var a = tr.pts[j - 1], b = tr.pts[j];
        lc.fillRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]) + 1, Math.abs(a[1] - b[1]) + 1);
      }
      var e0 = tr.pts[0], e1 = tr.pts[tr.pts.length - 1];
      lc.fillRect(e0[0] - 1, e0[1] - 1, 3, 3); lc.fillRect(e1[0] - 1, e1[1] - 1, 3, 3);
    });
    return { traces: traces, layer: layer };
  }
  function at(tr, s) {
    s = ((s % tr.total) + tr.total) % tr.total;
    for (var i = 1; i < tr.cum.length; i++) {
      if (s <= tr.cum[i]) {
        var f = (s - tr.cum[i - 1]) / ((tr.cum[i] - tr.cum[i - 1]) || 1), a = tr.pts[i - 1], b = tr.pts[i];
        return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      }
    }
    return tr.pts[0];
  }
  scenes.circuit = function (S, c) {
    if (!S.cache) S.cache = buildCircuit(S);
    c.globalAlpha = 1; c.drawImage(S.cache.layer, 0, 0);
    S.cache.traces.forEach(function (tr) {
      for (var p = 0; p < 2; p++) {
        var s = S.t * tr.sp + tr.off + p * tr.total / 2;
        for (var k = 5; k >= 0; k--) {
          var q = at(tr, s - k * 1.6);
          c.globalAlpha = Math.min(0.9, S.base * (k === 0 ? 2.2 : 1.6 - k * 0.22));
          c.fillStyle = k === 0 ? S.amb : S.acc;
          var sz = k === 0 ? 3 : 2;
          c.fillRect(Math.round(q[0]) - (sz >> 1), Math.round(q[1]) - (sz >> 1), sz, sz);
        }
      }
    });
  };

  scenes.beam = function (S, c) {
    var w = S.w, h = S.h, t = S.t, ys = [0.24, 0.5, 0.78];
    if (!S.cache) {
      var r = seeded(99 + S.w), ps = [];
      for (var i = 0; i < 70; i++) ps.push([r() * S.w, r() * S.h, 0.5 + r() * 1.5]);
      S.cache = { ps: ps };
    }
    S.cache.ps.forEach(function (p) {
      p[0] = (p[0] + p[2] * 0.03) % w;
      c.globalAlpha = S.base * 0.35; c.fillStyle = S.acc; c.fillRect(Math.round(p[0]), Math.round(p[1]), 1, 1);
    });
    for (var i = 0; i < ys.length; i++) {
      var y0 = ys[i] * h, slope = (i - 1) * 0.05, amp = 3 + i;
      var yAt = function (x) { return y0 + slope * (x - w / 2) + amp * Math.sin(x * 0.045 + t * 1.3 + i * 2) + 1.5 * Math.sin(x * 0.17 - t * 2.1); };
      c.globalAlpha = S.base * 0.7; c.fillStyle = S.acc;
      for (var x = 0; x < w; x++) c.fillRect(x, Math.round(yAt(x)), 1, 1);
      var hx = ((t * 38 + i * 140) % (w + 60)) - 30;
      c.globalAlpha = Math.min(0.9, S.base * 2); c.fillStyle = S.amb;
      for (var k = 0; k < 7; k++) { var xx = Math.round(hx - k); if (xx >= 0 && xx < w) c.fillRect(xx, Math.round(yAt(xx)), 1, 2); }
      c.globalAlpha = S.base * 1.2; c.fillStyle = S.acc;
      c.fillRect(1, Math.round(yAt(1)) - 2, 4, 5); c.fillRect(w - 5, Math.round(yAt(w - 5)) - 2, 4, 5);
    }
  };

  /* ---------- engine ---------- */
  function create(canvas, scene, strength) {
    var ctx = canvas.getContext('2d');
    var S = { w: 0, h: 0, t: reduce ? 4 : 0, scene: scenes[scene] ? scene : 'array', ang: null, cache: null,
              mult: { subtle: 0.6, normal: 1, bold: 1.6 }[strength] || 1, acc: '#4fe0f0', amb: '#ffb648', base: 0.3,
              sig: '', ptr: { x: 0, y: 0, at: -1e9 } };
    var running = false, last = 0, rt = 0;

    function palette() {
      var cs = getComputedStyle(document.documentElement);
      var acc = hexOr(cs.getPropertyValue('--accent'), '#4fe0f0'), amb = hexOr(cs.getPropertyValue('--amber'), '#ffb648');
      var bg = hexOr(cs.getPropertyValue('--bg'), '#070b11'), dark = lumOf(bg) < 0.5;
      var sig = acc + amb + dark;
      if (sig !== S.sig) { S.sig = sig; S.cache = null; }
      S.acc = acc; S.amb = amb; S.base = Math.min(0.85, (dark ? 0.3 : 0.3) * S.mult);
    }
    function size() {
      S.w = Math.max(40, Math.ceil(window.innerWidth / PX)); S.h = Math.max(40, Math.ceil(window.innerHeight / PX));
      canvas.width = S.w; canvas.height = S.h; S.cache = null; draw();
    }
    function draw() {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.clearRect(0, 0, S.w, S.h);
      scenes[S.scene](S, ctx); ctx.globalAlpha = 1;
    }
    function frame(ts) {
      if (!running) return;
      window.requestAnimationFrame(frame);
      if (document.hidden || ts - last < 1000 / FPS) return;
      S.t += Math.min(0.1, (ts - last) / 1000); last = ts; draw();
    }
    function refresh() { palette(); draw(); }

    palette(); size();
    window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(size, 150); });
    window.addEventListener('pointermove', function (e) { S.ptr.x = e.clientX / PX; S.ptr.y = e.clientY / PX; S.ptr.at = performance.now(); }, { passive: true });
    if (window.MutationObserver) new MutationObserver(refresh).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      if (mq.addEventListener) mq.addEventListener('change', refresh);
    }
    if (!reduce) { running = true; window.requestAnimationFrame(frame); }
    return {
      setScene: function (n) { if (scenes[n]) { S.scene = n; S.cache = null; S.ang = null; draw(); } },
      setStrength: function (s) { S.mult = { subtle: 0.6, normal: 1, bold: 1.6 }[s] || 1; S.sig = ''; refresh(); },
      refresh: refresh
    };
  }

  window.PixelBG = { create: create, scenes: Object.keys(scenes) };

  function boot() {
    var cv = document.getElementById('bg');
    if (cv && !cv.getAttribute('data-manual')) create(cv, cv.getAttribute('data-scene'), cv.getAttribute('data-strength'));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();

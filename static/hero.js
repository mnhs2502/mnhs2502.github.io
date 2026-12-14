/* Home hero visualization: EM wavefronts, a free-space optical link and integrated-circuit traces.
   One canvas, three parallax layers. Pauses when off screen or in a hidden tab.
   With reduced motion it draws one still frame. */
(function () {
  'use strict';
  var box = document.getElementById('heroViz');
  var cv = document.getElementById('heroCv');
  if (!box || !cv) return;
  var ctx = cv.getContext('2d');
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var TAU = Math.PI * 2;
  var W = 0, H = 0, dpr = 1, ic = null, traces = [], visible = true, t0 = performance.now();
  var mx = 0, my = 0, px = 0, py = 0, lastMove = -1e9, bursts = [], rafId = 0;

  function rng(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function C(a) { return 'rgba(92,212,255,' + a + ')'; }
  function B(a) { return 'rgba(96,150,255,' + a + ')'; }
  function Wt(a) { return 'rgba(220,240,255,' + a + ')'; }

  /* ---------- static IC layer (drawn once per size) ---------- */
  function buildIC() {
    var r = rng(7), g = Math.max(22, Math.round(Math.min(W, H) / 16));
    var off = document.createElement('canvas');
    off.width = Math.round(W * dpr); off.height = Math.round(H * dpr);
    var c = off.getContext('2d'); c.scale(dpr, dpr);
    traces = [];
    var cols = Math.floor(W / g), rows = Math.floor(H / g), i, j;
    for (i = 0; i < 30; i++) {
      var x = Math.floor(r() * cols) * g, y = Math.floor(r() * rows) * g, pts = [[x, y]], horiz = r() > 0.5, n = 3 + Math.floor(r() * 4);
      for (j = 0; j < n; j++) {
        var len = (1 + Math.floor(r() * 5)) * g * (r() > 0.5 ? 1 : -1);
        if (horiz) x = Math.max(0, Math.min(W, x + len)); else y = Math.max(0, Math.min(H, y + len));
        pts.push([x, y]); horiz = !horiz;
      }
      var cum = [0], L = 0;
      for (j = 1; j < pts.length; j++) { L += Math.abs(pts[j][0] - pts[j - 1][0]) + Math.abs(pts[j][1] - pts[j - 1][1]); cum.push(L); }
      if (L < g * 3) continue;
      traces.push({ p: pts, cum: cum, len: L, sp: 40 + r() * 60, ph: r() * L });
      c.strokeStyle = C(0.17); c.lineWidth = 1; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
      for (j = 1; j < pts.length; j++) c.lineTo(pts[j][0], pts[j][1]);
      c.stroke();
      c.fillStyle = C(0.35); c.beginPath(); c.arc(pts[0][0], pts[0][1], 2.4, 0, TAU); c.fill();
      c.strokeStyle = C(0.3); c.beginPath(); c.arc(pts[pts.length - 1][0], pts[pts.length - 1][1], 3.4, 0, TAU); c.stroke();
    }
    /* a die outline with pins, bottom right */
    var dw = g * 4, dh = g * 3, dx = Math.round(W * 0.66 / g) * g, dy = Math.round(H * 0.62 / g) * g;
    c.strokeStyle = B(0.45); c.lineWidth = 1.2; c.strokeRect(dx, dy, dw, dh);
    c.strokeStyle = B(0.22); c.strokeRect(dx + 8, dy + 8, dw - 16, dh - 16);
    for (i = 1; i < 8; i++) {
      c.fillStyle = B(0.5);
      c.fillRect(dx + i * dw / 8 - 1.5, dy - 5, 3, 5); c.fillRect(dx + i * dw / 8 - 1.5, dy + dh, 3, 5);
    }
    for (i = 1; i < 6; i++) { c.fillRect(dx - 5, dy + i * dh / 6 - 1.5, 5, 3); c.fillRect(dx + dw, dy + i * dh / 6 - 1.5, 5, 3); }
    c.strokeStyle = C(0.35); c.beginPath(); c.moveTo(dx + dw * 0.2, dy + dh * 0.5);
    c.lineTo(dx + dw * 0.4, dy + dh * 0.5); c.lineTo(dx + dw * 0.4, dy + dh * 0.3); c.lineTo(dx + dw * 0.8, dy + dh * 0.3);
    c.moveTo(dx + dw * 0.4, dy + dh * 0.5); c.lineTo(dx + dw * 0.8, dy + dh * 0.7); c.stroke();
    ic = { cv: off, die: [dx, dy, dw, dh] };
  }

  function tracePt(tr, s) {
    s = ((s % tr.len) + tr.len) % tr.len;
    for (var k = 1; k < tr.cum.length; k++) if (s <= tr.cum[k]) {
      var f = (s - tr.cum[k - 1]) / ((tr.cum[k] - tr.cum[k - 1]) || 1);
      return [tr.p[k - 1][0] + (tr.p[k][0] - tr.p[k - 1][0]) * f, tr.p[k - 1][1] + (tr.p[k][1] - tr.p[k - 1][1]) * f];
    }
    return tr.p[tr.p.length - 1];
  }

  /* ---------- sizing ---------- */
  function size() {
    var r = box.getBoundingClientRect();
    W = Math.max(200, Math.round(r.width)); H = Math.max(200, Math.round(r.height));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    buildIC();
    draw(performance.now());
  }

  /* ---------- drawing ---------- */
  function draw(now) {
    var t = reduce ? 2.2 : Math.max(0, (now - t0) / 1000), i, k;
    if (!reduce) {
      var idle = now - lastMove > 2500;
      var tx = idle ? Math.sin(t * 0.35) * 0.7 : mx, ty = idle ? Math.cos(t * 0.27) * 0.5 : my;
      px += (tx - px) * 0.05; py += (ty - py) * 0.05;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    /* layer 1: IC (slow parallax) */
    var o1x = px * 7, o1y = py * 5;
    ctx.drawImage(ic.cv, o1x, o1y, W, H);
    ctx.lineCap = 'round';
    for (i = 0; i < traces.length; i++) {
      var tr = traces[i], s = t * tr.sp + tr.ph;
      for (k = 0; k < 7; k++) {
        var q = tracePt(tr, s - k * 5);
        ctx.fillStyle = C(0.9 * (1 - k / 7));
        ctx.fillRect(q[0] + o1x - 1.5 + (k === 0 ? -0.5 : 0), q[1] + o1y - 1.5, k === 0 ? 3.4 : 3, k === 0 ? 3.4 : 3);
      }
    }
    var d = ic.die, bl = 0.5 + 0.5 * Math.sin(t * 2.2);
    ctx.fillStyle = B(0.08 + 0.1 * bl); ctx.fillRect(d[0] + 9 + o1x, d[1] + 9 + o1y, d[2] - 18, d[3] - 18);
    ctx.font = '500 10.5px "IBM Plex Mono", monospace'; ctx.fillStyle = C(0.6); ctx.textBaseline = 'alphabetic';
    ctx.fillText('LNA · 28 GHz', d[0] + 12 + o1x, d[1] + d[3] - 14 + o1y);

    /* layer 2: EM wavefronts from an antenna (medium parallax) */
    var o2x = px * 14, o2y = py * 10, sx = W * 0.27 + o2x, sy = H * 0.5 + o2y, R = Math.max(W, H) * 0.78;
    var period = 5.2, nR = 6;
    for (i = 0; i < nR; i++) {
      var ph = ((t / period) + i / nR) % 1, rr = ph * R, a = Math.pow(1 - ph, 1.6) * 0.55;
      ctx.strokeStyle = C(a); ctx.lineWidth = Math.max(0.5, 1.5 - ph);
      ctx.beginPath(); ctx.arc(sx, sy, Math.max(0.1, rr), 0, TAU); ctx.stroke();
      ctx.strokeStyle = B(a * 0.45); ctx.lineWidth = 6 * (1 - ph) + 1;
      ctx.beginPath(); ctx.arc(sx, sy, Math.max(0.1, rr), -0.5, 0.5); ctx.stroke();
    }
    for (i = bursts.length - 1; i >= 0; i--) {
      var b = bursts[i], age = (now - b.t) / 2600;
      if (age >= 1) { bursts.splice(i, 1); continue; }
      ctx.strokeStyle = Wt(0.55 * (1 - age)); ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(b.x, b.y, Math.max(0.1, age * R * 0.55), 0, TAU); ctx.stroke();
      ctx.strokeStyle = C(0.35 * (1 - age)); ctx.beginPath(); ctx.arc(b.x, b.y, Math.max(0.1, age * R * 0.55 * 0.82), 0, TAU); ctx.stroke();
    }
    /* antenna glyph */
    ctx.strokeStyle = Wt(0.85); ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(sx, sy + 20); ctx.lineTo(sx, sy - 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(sx - 11, sy - 18); ctx.lineTo(sx, sy - 4); ctx.lineTo(sx + 11, sy - 18); ctx.stroke();
    ctx.fillStyle = C(0.9); ctx.beginPath(); ctx.arc(sx, sy - 4, 3 + Math.sin(t * 6) * 0.8, 0, TAU); ctx.fill();
    /* carrier with a slow envelope, lower third */
    var by = H * 0.86 + o2y * 0.6;
    ctx.strokeStyle = C(0.75); ctx.lineWidth = 1.6; ctx.beginPath();
    for (var x = 0; x <= W; x += 3) {
      var env = 0.45 + 0.55 * Math.abs(Math.sin(x / W * 5.5 - t * 0.6)), y = by + Math.sin(x / 15 - t * 5.5) * 9 * env;
      if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.strokeStyle = B(0.28); ctx.lineWidth = 1; ctx.beginPath();
    for (x = 0; x <= W; x += 3) { var e2 = 0.45 + 0.55 * Math.abs(Math.sin(x / W * 5.5 - t * 0.6)); ctx.lineTo(x, by - 9 * e2 - 2); }
    ctx.stroke();
    ctx.font = '500 10.5px "IBM Plex Mono", monospace'; ctx.fillStyle = C(0.62);
    ctx.fillText('λ = c / f', sx - 22, sy + 40);
    ctx.fillText('modulated carrier', 14 + o2x * 0.4, by + 28);

    /* metasurface strip (top left): a phase gradient you can see travelling */
    var mxs = W * 0.06 + o2x * 0.8, mys = H * 0.13 + o2y * 0.8, cells = 12, cw = Math.min(16, W / 28);
    for (i = 0; i < cells; i++) {
      var pv = 0.5 + 0.5 * Math.sin(i * 0.9 - t * 3.2);
      ctx.fillStyle = C(0.12 + 0.6 * pv); ctx.fillRect(mxs + i * (cw + 3), mys, cw, cw);
      ctx.strokeStyle = C(0.5); ctx.lineWidth = 1; ctx.strokeRect(mxs + i * (cw + 3) + 0.5, mys + 0.5, cw - 1, cw - 1);
    }
    ctx.fillStyle = C(0.62); ctx.fillText('metasurface · phase gradient', mxs, mys + cw + 16);

    /* layer 3: free-space optical link (fast parallax) */
    var o3x = px * 24, o3y = py * 16;
    var ax = W * 0.14 + o3x, ay = H * 0.76 + o3y, bx = W * 0.88 + o3x, byy = H * 0.2 + o3y;
    var dx = bx - ax, dy = byy - ay, L = Math.sqrt(dx * dx + dy * dy), ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
    /* divergence cone */
    var spread = 14;
    var gr = ctx.createLinearGradient(ax, ay, bx, byy);
    gr.addColorStop(0, B(0.0)); gr.addColorStop(0.5, B(0.1)); gr.addColorStop(1, C(0.18));
    ctx.fillStyle = gr; ctx.beginPath(); ctx.moveTo(ax, ay);
    ctx.lineTo(bx + nx * spread, byy + ny * spread); ctx.lineTo(bx - nx * spread, byy - ny * spread); ctx.closePath(); ctx.fill();
    /* turbulence cells drifting across the path */
    for (i = 0; i < 5; i++) {
      var f = ((t * 0.045 + i * 0.21) % 1), cx = ax + dx * f, cy = ay + dy * f + Math.sin(t * 0.8 + i * 2) * 18;
      var rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, 34);
      rg.addColorStop(0, Wt(0.07)); rg.addColorStop(1, Wt(0));
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(cx, cy, 34, 0, TAU); ctx.fill();
    }
    /* beam centreline with scintillation */
    ctx.strokeStyle = C(0.55); ctx.lineWidth = 1.4; ctx.setLineDash([2, 5]); ctx.lineDashOffset = -t * 30; ctx.beginPath();
    for (i = 0; i <= 40; i++) {
      var u = i / 40, w = Math.sin(u * 11 - t * 2.6) * 3 * Math.sin(u * Math.PI) + Math.sin(u * 23 + t * 4.1) * 1.4 * Math.sin(u * Math.PI);
      var qx = ax + dx * u + nx * w, qy = ay + dy * u + ny * w;
      if (i === 0) ctx.moveTo(qx, qy); else ctx.lineTo(qx, qy);
    }
    ctx.stroke(); ctx.setLineDash([]);
    /* photon pulses */
    var rxFlash = 0;
    for (i = 0; i < 5; i++) {
      var pr = ((t * 0.42 + i / 5) % 1), w2 = Math.sin(pr * 11 - t * 2.6) * 3 * Math.sin(pr * Math.PI);
      var qx2 = ax + dx * pr + nx * w2, qy2 = ay + dy * pr + ny * w2;
      var tail = ctx.createLinearGradient(qx2 - ux * 26, qy2 - uy * 26, qx2, qy2);
      tail.addColorStop(0, C(0)); tail.addColorStop(1, Wt(0.95));
      ctx.strokeStyle = tail; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(qx2 - ux * 26, qy2 - uy * 26); ctx.lineTo(qx2, qy2); ctx.stroke();
      ctx.fillStyle = Wt(1); ctx.beginPath(); ctx.arc(qx2, qy2, 2.4, 0, TAU); ctx.fill();
      if (pr > 0.93) rxFlash = Math.max(rxFlash, (pr - 0.93) / 0.07);
    }
    /* transmitter */
    ctx.strokeStyle = C(0.9); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(ax, ay, 9, 0, TAU); ctx.stroke();
    ctx.fillStyle = C(0.35 + 0.35 * Math.sin(t * 5)); ctx.beginPath(); ctx.arc(ax, ay, 4.4, 0, TAU); ctx.fill();
    var tp = (t * 0.7) % 1; ctx.strokeStyle = C(0.5 * (1 - tp)); ctx.beginPath(); ctx.arc(ax, ay, 9 + tp * 22, 0, TAU); ctx.stroke();
    /* receiver aperture */
    ctx.save(); ctx.translate(bx, byy); ctx.rotate(Math.atan2(dy, dx));
    ctx.strokeStyle = Wt(0.85); ctx.lineWidth = 1.8; ctx.beginPath(); ctx.arc(0, 0, 14, -Math.PI / 2, Math.PI / 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(0, 14); ctx.stroke(); ctx.restore();
    var rf = rxFlash; ctx.strokeStyle = Wt(0.7 * rf); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(bx, byy, 14 + 18 * rf, 0, TAU); ctx.stroke();
    ctx.fillStyle = C(0.25 + 0.6 * rf); ctx.beginPath(); ctx.arc(bx, byy, 5, 0, TAU); ctx.fill();
    ctx.fillStyle = C(0.7);
    ctx.fillText('1550 nm', ax - 14, ay + 28);
    ctx.fillText('FSO link', bx - 46, byy - 24);
  }

  /* ---------- loop ---------- */
  function frame(now) {
    rafId = 0;
    if (!visible || document.hidden) return;
    draw(now);
    if (!reduce) {
      var y = window.scrollY || 0; box.style.setProperty('--py', (Math.min(y, 800) * -0.05).toFixed(1) + 'px');
      rafId = requestAnimationFrame(frame);
    }
  }
  function kick() { if (!rafId && !reduce && visible && !document.hidden) rafId = requestAnimationFrame(frame); }

  if (window.ResizeObserver) new ResizeObserver(function () { size(); }).observe(box); else window.addEventListener('resize', size);
  if (window.IntersectionObserver) new IntersectionObserver(function (e) { visible = e[0].isIntersecting; kick(); }).observe(box);
  document.addEventListener('visibilitychange', kick);
  var hero = box.closest('.hero2') || box;
  hero.addEventListener('pointermove', function (e) {
    var r = hero.getBoundingClientRect();
    mx = ((e.clientX - r.left) / r.width - 0.5) * 2; my = ((e.clientY - r.top) / r.height - 0.5) * 2; lastMove = performance.now();
  });
  box.addEventListener('pointerdown', function (e) {
    var r = box.getBoundingClientRect(); bursts.push({ x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now() });
    if (bursts.length > 6) bursts.shift();
  });
  size(); kick();
})();

/* Event banner (shown only between its two dates, Dhaka time; the cross hides it until the next page load) and rotating quote strip */
(function () {
  'use strict';
  var bn = document.getElementById('evtBanner');
  if (bn) {
    var today = new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10), f = bn.getAttribute('data-from'), t = bn.getAttribute('data-to');
    if ((!f || today >= f) && (!t || today <= t)) bn.hidden = false;
    /* Closing only hides it for this page view. Nothing is stored, so it returns on every visit and page load. */
    var x = document.getElementById('evtClose');
    if (x) x.addEventListener('click', function () { bn.hidden = true; });
  }
  var st = document.getElementById('quoteStrip');
  if (!st) return;
  var qs; try { qs = JSON.parse(st.getAttribute('data-quotes')); } catch (e) { return; }
  if (!qs || qs.length < 2) return;
  var tx = document.getElementById('qText'), by = document.getElementById('qBy'), i = 0, timer = 0, paused = false;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function show(n) {
    i = (n + qs.length) % qs.length;
    st.classList.add('fade');
    setTimeout(function () { tx.textContent = '“' + qs[i].text + '”'; by.textContent = qs[i].by; st.classList.remove('fade'); }, reduce ? 0 : 600);
  }
  function loop() { clearInterval(timer); if (!reduce) timer = setInterval(function () { if (!paused && !document.hidden) show(i + 1); }, 9000); }
  i = Math.floor(Math.random() * qs.length); tx.textContent = '“' + qs[i].text + '”'; by.textContent = qs[i].by;
  st.addEventListener('mouseenter', function () { paused = true; });
  st.addEventListener('mouseleave', function () { paused = false; });
  st.addEventListener('focusin', function () { paused = true; });
  st.addEventListener('focusout', function () { paused = false; });
  document.getElementById('qNext').addEventListener('click', function () { show(i + 1); loop(); });
  loop();
})();


/* Sticky menu bar: slides away when scrolling down, returns when scrolling up, near the top, or on keyboard focus */
(function () {
  'use strict';
  var bar = document.querySelector('.bar');
  if (!bar) return;
  var last = window.pageYOffset || 0, ticking = false, DELTA = 8, TOP = 80;
  function show() { bar.classList.remove('bar-hide'); }
  function hide() { bar.classList.add('bar-hide'); }
  function update() {
    ticking = false;
    var y = Math.max(0, window.pageYOffset || 0);
    if (y < TOP) { show(); last = y; return; }
    if (Math.abs(y - last) < DELTA) return;
    if (y > last) hide(); else show();
    last = y;
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }, { passive: true });
  bar.addEventListener('focusin', show);
  window.addEventListener('keydown', function (e) { if (e.key === 'Tab') show(); });
})();

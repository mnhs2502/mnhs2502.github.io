/* Extras: boot screen, scroll signal bars, CRT toggle, spectrum easter egg,
   and the interactive research widgets (beam steering, Smith chart, LDO regulation). */
(function () {
  'use strict';
  var root = document.documentElement;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var redraws = [];

  function col(name, fb) {
    var v = getComputedStyle(root).getPropertyValue(name).trim();
    return /^#[0-9a-f]{6}$/i.test(v) ? v : fb;
  }
  function pt(c, x, y, s) { c.fillRect(Math.round(x), Math.round(y), s || 1, s || 1); }
  function line(c, x0, y0, x1, y1) {
    var dx = x1 - x0, dy = y1 - y0, n = Math.max(Math.abs(dx), Math.abs(dy)) || 1;
    for (var i = 0; i <= n; i++) pt(c, x0 + dx * i / n, y0 + dy * i / n);
  }
  function setup(cv, W, H) { cv.width = W; cv.height = H; var c = cv.getContext('2d'); c.clearRect(0, 0, W, H); return c; }
  function fmt(v, d) { return (Math.abs(v) < 1e-9 ? 0 : v).toFixed(d); }

  /* ---------- scroll signal bars ---------- */
  var sig = $('#sig');
  if (sig) {
    var bars = $$('i', sig), pend = false;
    var upd = function () {
      pend = false;
      var max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      var p = Math.min(1, Math.max(0, window.scrollY / max));
      var lit = Math.max(1, Math.ceil(p * 5));
      bars.forEach(function (b, i) { b.classList.toggle('on', i < lit); });
      sig.setAttribute('aria-label', 'Scroll progress ' + Math.round(p * 100) + ' percent');
    };
    window.addEventListener('scroll', function () { if (!pend) { pend = true; requestAnimationFrame(upd); } }, { passive: true });
    window.addEventListener('resize', upd);
    upd();
  }

  /* ---------- CRT scanlines ---------- */
  var crt = $('#crtBtn');
  if (crt) {
    var saved = null;
    try { saved = localStorage.getItem('crt'); } catch (e) {}
    if (saved === null && document.body.getAttribute('data-crt') === '1') root.classList.add('crt');
    var sync = function () { crt.setAttribute('aria-pressed', String(root.classList.contains('crt'))); };
    crt.addEventListener('click', function () {
      root.classList.toggle('crt');
      try { localStorage.setItem('crt', root.classList.contains('crt') ? '1' : '0'); } catch (e) {}
      sync();
    });
    sync();
  }

  /* ---------- boot screen ---------- */
  var boot = $('#boot');
  if (boot) {
    if (root.classList.contains('no-boot')) {
      boot.parentNode.removeChild(boot);
    } else {
      try { sessionStorage.setItem('booted', '1'); } catch (e) {}
      var name = boot.getAttribute('data-name') || 'SITE';
      var out = $('#bootText'), lines = [
        name + ' RESEARCH TERMINAL v1.0', '',
        'LOADING ANTENNA ARRAY ........ OK', 'LOADING CHANNEL MODEL ........ OK',
        'LOADING FSO LINK ............. OK', 'LOADING RFIC FRONT END ....... OK',
        'LOADING ANALOG BLOCKS ........ OK', '', 'READY.'
      ];
      var i = 0, done = false, timer = null;
      var finish = function () {
        if (done) return; done = true; clearInterval(timer);
        boot.classList.add('off');
        setTimeout(function () { if (boot.parentNode) boot.parentNode.removeChild(boot); }, 400);
        window.removeEventListener('keydown', finish); boot.removeEventListener('click', finish);
      };
      timer = setInterval(function () {
        if (i < lines.length) { out.textContent += lines[i++] + '\n'; }
        else { clearInterval(timer); setTimeout(finish, 450); }
      }, 170);
      window.addEventListener('keydown', finish); boot.addEventListener('click', finish);
    }
  }

  /* ---------- spectrum analyzer easter egg: type "spectrum" ---------- */
  var typed = '', specBox = null, specRaf = 0;
  function openSpectrum() {
    if (specBox) { closeSpectrum(); return; }
    specBox = document.createElement('div');
    specBox.className = 'spec';
    specBox.innerHTML = '<div class="spec-h"><span>SPECTRUM ANALYZER</span><button type="button" aria-label="Close spectrum analyzer">ESC</button></div>' +
      '<canvas width="150" height="70" aria-label="Animated spectrum with peaks at 24, 28, 60 and 100 GHz" role="img"></canvas><div class="spec-m" aria-live="off"></div>';
    document.body.appendChild(specBox);
    $('button', specBox).addEventListener('click', closeSpectrum);
    var cv = $('canvas', specBox), c = cv.getContext('2d'), mk = $('.spec-m', specBox);
    var peaks = [[24, 1], [28, 0.55], [60, 0.4], [100, 0.7]], hold = [], t0 = performance.now();
    for (var k = 0; k < 150; k++) hold.push(0);
    var frame = function () {
      specRaf = requestAnimationFrame(frame);
      var t = (performance.now() - t0) / 1000, W = 150, H = 70, best = 0, bx = 0;
      c.clearRect(0, 0, W, H);
      c.fillStyle = col('--line', '#22364f');
      for (var g = 0; g <= W; g += 15) c.fillRect(g, 0, 1, H);
      for (var h = 0; h <= H; h += 14) c.fillRect(0, h, W, 1);
      for (var x = 0; x < W; x++) {
        var f = x / W * 110, v = 0.06 + Math.random() * 0.05;
        for (var p = 0; p < peaks.length; p++) v += peaks[p][1] * (0.85 + 0.15 * Math.sin(t * 3 + p)) * Math.exp(-Math.pow((f - peaks[p][0]) / 1.4, 2));
        hold[x] = Math.max(hold[x] * 0.995, v);
        if (v > best) { best = v; bx = x; }
        c.fillStyle = col('--muted', '#93a7bb'); pt(c, x, H - 2 - hold[x] * 56);
        c.fillStyle = col('--accent', '#4fe0f0'); c.fillRect(x, Math.round(H - 2 - v * 56), 1, 2);
      }
      c.fillStyle = col('--amber', '#ffb648'); c.fillRect(bx - 1, Math.round(H - 8 - best * 56), 3, 3);
      mk.textContent = 'MKR ' + (bx / 150 * 110).toFixed(1) + ' GHz   ' + (-60 + best * 55).toFixed(1) + ' dBm';
    };
    frame();
  }
  function closeSpectrum() { cancelAnimationFrame(specRaf); if (specBox && specBox.parentNode) specBox.parentNode.removeChild(specBox); specBox = null; }
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closeSpectrum(); return; }
    var tag = (e.target && e.target.tagName) || '';
    if (/INPUT|TEXTAREA|SELECT/.test(tag) || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
    typed = (typed + e.key.toLowerCase()).slice(-8);
    if (typed === 'spectrum') { typed = ''; openSpectrum(); }
  });

  /* ---------- beam steering bench ---------- */
  var risCv = $('#risCv');
  if (risCv) {
    var rAng = $('#risAng'), rN = $('#risN'), rB = $('#risBits');
    var risDraw = function () {
      var N = +rN.value, th = +rAng.value * Math.PI / 180, nb = +rB.value;
      $('#risAngOut').textContent = rAng.value + '°'; $('#risNOut').textContent = N;
      var psi = [], n, a, i;
      for (n = 0; n < N; n++) {
        var p = -Math.PI * n * Math.sin(th);
        if (nb) { var q = 2 * Math.PI / Math.pow(2, nb); p = Math.round(p / q) * q; }
        psi.push(p);
      }
      var af = [], deg = [];
      for (a = -90; a <= 90.0001; a += 0.5) {
        var phi = a * Math.PI / 180, re = 0, im = 0;
        for (n = 0; n < N; n++) { var ph = Math.PI * n * Math.sin(phi) + psi[n]; re += Math.cos(ph); im += Math.sin(ph); }
        af.push(Math.sqrt(re * re + im * im)); deg.push(a);
      }
      var pk = 0;
      for (i = 1; i < af.length; i++) if (af[i] > af[pk]) pk = i;
      var peak = af[pk], half = peak / Math.SQRT2, l = pk, r = pk;
      while (l > 0 && af[l] > half) l--;
      while (r < af.length - 1 && af[r] > half) r++;
      var lm = pk, rm = pk;
      while (lm > 0 && af[lm - 1] <= af[lm]) lm--;
      while (rm < af.length - 1 && af[rm + 1] <= af[rm]) rm++;
      var sl = 0;
      for (i = 0; i < af.length; i++) if ((i < lm || i > rm) && af[i] > sl) sl = af[i];
      var xl = deg[l], xr = deg[r];
      if (l < pk && af[l] < half) xl = deg[l] + (half - af[l]) / (af[l + 1] - af[l]) * (deg[l + 1] - deg[l]);
      if (r > pk && af[r] < half) xr = deg[r] - (half - af[r]) / (af[r - 1] - af[r]) * (deg[r] - deg[r - 1]);
      $('#risHp').textContent = fmt(xr - xl, 1);
      $('#risG').textContent = fmt(10 * Math.log10(peak * peak / N), 1);
      $('#risSll').textContent = sl > 0 ? fmt(20 * Math.log10(sl / peak), 1) : '—';
      var step = -180 * Math.sin(th); $('#risPh').textContent = fmt(step, 0);

      var W = 200, H = 120, c = setup(risCv, W, H), cx = 100, cy = 106, R = 92;
      c.fillStyle = col('--line', '#22364f');
      [0, -10, -20, -30].forEach(function (db) {
        var rr = R * (1 + db / 30);
        for (var s = 0; s < rr * 6; s += 2) { var t = s / (rr * 6) * Math.PI; pt(c, cx + rr * Math.cos(t), cy - rr * Math.sin(t)); }
      });
      line(c, cx, cy, cx, cy - R); line(c, 6, cy, 194, cy);
      c.fillStyle = col('--amber', '#ffb648');
      line(c, cx, cy, cx + R * Math.sin(th), cy - R * Math.cos(th));
      c.fillStyle = col('--accent', '#4fe0f0');
      var px = null, py = null;
      for (i = 0; i < af.length; i++) {
        var db = 20 * Math.log10(Math.max(af[i] / N, 0.001)), rr = R * (1 + Math.max(db, -30) / 30), ph = deg[i] * Math.PI / 180;
        var x = cx + rr * Math.sin(ph), y = cy - rr * Math.cos(ph);
        if (px !== null) line(c, px, py, x, y);
        px = x; py = y;
      }
      var sz = Math.max(2, Math.min(6, Math.floor(170 / N))), x0 = Math.round(cx - N * sz / 2);
      for (n = 0; n < N; n++) {
        c.globalAlpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.cos(psi[n]));
        c.fillRect(x0 + n * sz, H - 8, sz - 1, 5);
      }
      c.globalAlpha = 1;
    };
    [rAng, rN, rB].forEach(function (el) { el.addEventListener('input', risDraw); });
    redraws.push(risDraw); risDraw();
  }

  /* ---------- Smith chart bench ---------- */
  var smCv = $('#smithCv');
  if (smCv) {
    var sR = $('#smR'), sX = $('#smX'), drag = false, SW = 160, SC = 80, SRAD = 72;
    var smDraw = function () {
      var R = +sR.value, X = +sX.value, zr = R / 50, zi = X / 50;
      var d = (zr + 1) * (zr + 1) + zi * zi, u = ((zr - 1) * (zr + 1) + zi * zi) / d, v = 2 * zi / d;
      var g = Math.sqrt(u * u + v * v);
      $('#smROut').textContent = R + ' Ω'; $('#smXOut').textContent = X + ' Ω';
      $('#smG').textContent = fmt(g, 3);
      $('#smV').textContent = g > 0.9995 ? '>999' : fmt((1 + g) / (1 - g), 2);
      $('#smRL').textContent = g < 1e-4 ? '∞' : fmt(-20 * Math.log10(g), 1);
      $('#smML').textContent = fmt(-10 * Math.log10(1 - g * g), 2);
      var c = setup(smCv, SW, SW), i, a;
      var P = function (uu, vv) { pt(c, SC + uu * SRAD, SC - vv * SRAD); };
      c.fillStyle = col('--fg', '#d8e3ee'); c.globalAlpha = 0.9;
      for (a = 0; a < 360; a += 0.7) P(Math.cos(a * Math.PI / 180), Math.sin(a * Math.PI / 180));
      c.globalAlpha = 0.3; c.fillStyle = col('--accent', '#4fe0f0');
      [0.2, 0.5, 1, 2, 5].forEach(function (rr) {
        var c0 = rr / (1 + rr), rad = 1 / (1 + rr);
        for (a = 0; a < 360; a += 1) P(c0 + rad * Math.cos(a * Math.PI / 180), rad * Math.sin(a * Math.PI / 180));
      });
      [0.2, 0.5, 1, 2, 5, -0.2, -0.5, -1, -2, -5].forEach(function (xx) {
        var rad = 1 / Math.abs(xx), cv0 = 1 / xx;
        for (a = 0; a < 360; a += 0.6) {
          var uu = 1 + rad * Math.cos(a * Math.PI / 180), vv = cv0 + rad * Math.sin(a * Math.PI / 180);
          if (uu * uu + vv * vv <= 1.0004) P(uu, vv);
        }
      });
      for (i = -SRAD; i <= SRAD; i++) pt(c, SC + i, SC);
      c.globalAlpha = 1; c.fillStyle = col('--amber', '#ffb648');
      line(c, SC, SC, SC + u * SRAD, SC - v * SRAD);
      c.fillRect(Math.round(SC + u * SRAD) - 2, Math.round(SC - v * SRAD) - 2, 5, 5);
    };
    var fromPointer = function (e) {
      var rc = smCv.getBoundingClientRect();
      var u = ((e.clientX - rc.left) / rc.width * SW - SC) / SRAD, v = (SC - (e.clientY - rc.top) / rc.height * SW) / SRAD;
      var g = Math.sqrt(u * u + v * v); if (g > 0.985) { u *= 0.985 / g; v *= 0.985 / g; }
      var dn = (1 - u) * (1 - u) + v * v, zr = (1 - u * u - v * v) / dn, zi = 2 * v / dn;
      sR.value = Math.max(1, Math.min(300, Math.round(zr * 50))); sX.value = Math.max(-200, Math.min(200, Math.round(zi * 50)));
      smDraw();
    };
    smCv.addEventListener('pointerdown', function (e) { drag = true; try { smCv.setPointerCapture(e.pointerId); } catch (x) {} fromPointer(e); });
    smCv.addEventListener('pointermove', function (e) { if (drag) fromPointer(e); });
    smCv.addEventListener('pointerup', function () { drag = false; });
    smCv.addEventListener('pointercancel', function () { drag = false; });
    [sR, sX].forEach(function (el) { el.addEventListener('input', smDraw); });
    $$('[data-sm]').forEach(function (b) {
      b.addEventListener('click', function () { var p = b.getAttribute('data-sm').split(','); sR.value = p[0]; sX.value = p[1]; smDraw(); });
    });
    redraws.push(smDraw); smDraw();
  }

  /* ---------- LDO load-regulation model ---------- */
  var ldoCv = $('#ldoCv');
  if (ldoCv) {
    var lI = $('#ldoI'), lA = $('#ldoA'), lL = $('#ldoL'), lV = $('#ldoV');
    var ldoDraw = function () {
      var I = +lI.value * 1e-3, AdB = +lA.value, lam = +lL.value, vov = +lV.value, A = Math.pow(10, AdB / 20);
      $('#ldoIOut').textContent = lI.value + ' mA'; $('#ldoAOut').textContent = AdB + ' dB';
      $('#ldoLOut').textContent = (+lL.value).toFixed(2) + ' /V'; $('#ldoVOut').textContent = (+lV.value).toFixed(2) + ' V';
      var model = function (Ia) {
        var ro = 1 / (lam * Ia), gm = 2 * Ia / vov, Rd = 100e3, Rol = ro * Rd / (ro + Rd);
        var T = A * 0.5 * gm * Rol; return { T: T, R: Rol / (1 + T) };
      };
      var N = 98, xs = [], vs = [], v = 1.2, i, prev = model(0.1e-3).R;
      xs.push(0.1); vs.push(v);
      for (i = 1; i <= N; i++) {
        var Ia = (0.1 + 4.9 * i / N) * 1e-3, cur = model(Ia).R;
        v -= 0.5 * (prev + cur) * (4.9e-3 / N); prev = cur; xs.push(Ia * 1e3); vs.push(v);
      }
      var dV = (1.2 - vs[N]) * 1000, m = model(I);
      $('#ldoT').textContent = fmt(20 * Math.log10(Math.max(m.T, 1e-6)), 1);
      $('#ldoR').textContent = m.R < 10 ? fmt(m.R, 2) : fmt(m.R, 0);
      $('#ldoD').textContent = fmt(dV, dV < 10 ? 2 : 1); $('#ldoM').textContent = fmt(dV / 4.9, 3);
      var span = Math.max(dV / 1000, 0.002), top = 1.2 + 0.08 * span, bot = 1.2 - 1.15 * span;
      var sc = $('#ldoScale'); if (sc) sc.textContent = 'Vertical axis: ' + top.toFixed(4) + ' V (top) to ' + bot.toFixed(4) + ' V (bottom). Horizontal axis: 0 to 5 mA.';
      var W = 200, H = 120, c = setup(ldoCv, W, H), L = 8, Rr = 192, T0 = 8, B0 = 108;
      var X = function (mA) { return L + mA / 5 * (Rr - L); }, Y = function (vv) { return T0 + (top - vv) / (top - bot) * (B0 - T0); };
      c.fillStyle = col('--line', '#22364f');
      for (i = 0; i <= 5; i++) for (var yy = T0; yy <= B0; yy += 4) pt(c, X(i), yy);
      for (i = 0; i <= 4; i++) for (var xx = L; xx <= Rr; xx += 4) pt(c, xx, T0 + i * (B0 - T0) / 4);
      c.fillStyle = col('--amber', '#ffb648'); line(c, X(0), Y(1.2), Rr, Y(1.2));
      c.fillStyle = col('--accent', '#4fe0f0');
      for (i = 1; i <= N; i++) { line(c, X(xs[i - 1]), Y(vs[i - 1]), X(xs[i]), Y(vs[i])); line(c, X(xs[i - 1]), Y(vs[i - 1]) + 1, X(xs[i]), Y(vs[i]) + 1); }
      var vm = vs[Math.max(0, Math.min(N, Math.round((+lI.value - 0.1) / 4.9 * N)))];
      c.fillStyle = col('--fg', '#d8e3ee'); c.fillRect(Math.round(X(+lI.value)) - 2, Math.round(Y(vm)) - 2, 5, 5);
    };
    [lI, lA, lL, lV].forEach(function (el) { el.addEventListener('input', ldoDraw); });
    redraws.push(ldoDraw); ldoDraw();
  }

  /* redraw canvases when the theme changes */
  if (redraws.length && window.MutationObserver) {
    new MutationObserver(function () { redraws.forEach(function (f) { f(); }); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  }
})();

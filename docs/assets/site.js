(function () {
  var root = document.documentElement;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  /* theme toggle */
  var themeBtn = $('#themeBtn');
  if (themeBtn) themeBtn.addEventListener('click', function () {
    var cur = root.getAttribute('data-theme');
    if (!cur) cur = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    var next = cur === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('theme', next); } catch (e) {}
    drawScope();
  });

  /* clock, Dhaka time */
  var clock = $('#clock');
  function tick() {
    if (!clock) return;
    try {
      clock.textContent = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Dhaka', hour12: false });
    } catch (e) { clock.textContent = '--:--:--'; }
  }
  tick(); setInterval(tick, 1000);

  /* oscilloscope: two traces at the ratio of the two bands, not to scale */
  var canvas = $('#scope');
  var ctx = canvas ? canvas.getContext('2d') : null;
  var W = 192, H = 96, phase = 0;
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function cssVar(n) { return getComputedStyle(root).getPropertyValue(n).trim(); }
  function drawScope() {
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#04080c'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(130,160,190,0.16)';
    for (var gx = 0; gx <= W; gx += 16) ctx.fillRect(gx, 0, 1, H);
    for (var gy = 0; gy <= H; gy += 16) ctx.fillRect(0, gy, W, 1);
    ctx.fillStyle = 'rgba(130,160,190,0.32)';
    ctx.fillRect(0, H / 2, W, 1); ctx.fillRect(W / 2, 0, 1, H);
    var c1 = cssVar('--accent') || '#4fe0f0', c2 = cssVar('--amber') || '#ffb648';
    var ratio = 100 / 24;
    for (var x = 0; x < W; x++) {
      var t = x / W * Math.PI * 2 * 1.5;
      var y1 = Math.round(H * 0.3 + Math.sin(t + phase) * 14);
      var y2 = Math.round(H * 0.72 + Math.sin(t * ratio + phase * 1.6) * 10);
      ctx.fillStyle = c1; ctx.fillRect(x, y1, 1, 2);
      ctx.fillStyle = c2; ctx.fillRect(x, y2, 1, 2);
    }
  }
  if (canvas) {
    canvas.width = W; canvas.height = H;
    drawScope();
    if (!reduce) {
      var last = 0;
      (function loop(ts) {
        if (ts - last > 60) { phase += 0.12; drawScope(); last = ts; }
        requestAnimationFrame(loop);
      })(0);
    }
  }

  /* link bench: wavelength and free-space path loss */
  var f = $('#freq'), d = $('#dist');
  function bench() {
    if (!f || !d) return;
    var fg = parseFloat(f.value), dm = parseFloat(d.value);
    var lam = 299.792458 / fg;                         /* mm */
    var fspl = 20 * Math.log10(4 * Math.PI * dm / (lam / 1000));
    $('#freqOut').textContent = fg.toFixed(fg % 1 ? 1 : 0) + ' GHz';
    $('#distOut').textContent = dm + ' m';
    $('#lamOut').textContent = lam.toFixed(lam < 10 ? 2 : 1);
    $('#halfOut').textContent = (lam / 2).toFixed(lam < 10 ? 2 : 1);
    $('#fsplOut').textContent = fspl.toFixed(1);
  }
  if (f && d) {
    f.addEventListener('input', bench); d.addEventListener('input', bench);
    $$('[data-preset]').forEach(function (b) {
      b.addEventListener('click', function () { f.value = b.getAttribute('data-preset'); bench(); });
    });
    bench();
  }

  /* publication register: filter, search, BibTeX */
  var recs = $$('.rec');
  if (recs.length) {
    var q = $('#q'), count = $('#count'), status = 'all';
    var apply = function () {
      var term = q ? q.value.trim().toLowerCase() : '', n = 0;
      recs.forEach(function (r) {
        var ok = (status === 'all' || r.getAttribute('data-status') === status) &&
                 (!term || r.getAttribute('data-text').indexOf(term) !== -1);
        r.hidden = !ok; if (ok) n++;
      });
      if (count) count.textContent = n + ' of ' + recs.length + ' records';
      var none = $('#none'); if (none) none.hidden = n !== 0;
    };
    if (q) q.addEventListener('input', apply);
    $$('.chip-btn').forEach(function (b) {
      b.addEventListener('click', function () {
        $$('.chip-btn').forEach(function (o) { o.setAttribute('aria-pressed', 'false'); });
        b.setAttribute('aria-pressed', 'true'); status = b.getAttribute('data-filter'); apply();
      });
    });
    apply();
  }
  $$('.bib-toggle').forEach(function (b) {
    b.addEventListener('click', function () {
      var box = document.getElementById(b.getAttribute('aria-controls'));
      if (box) { box.hidden = !box.hidden; b.setAttribute('aria-expanded', String(!box.hidden)); }
    });
  });
  $$('.copy-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      var src = document.getElementById(b.getAttribute('data-src'));
      if (!src) return;
      var text = src.textContent;
      var done = function () { var o = b.textContent; b.textContent = 'Copied'; setTimeout(function () { b.textContent = o; }, 1400); };
      var fallback = function () {
        try { var r = document.createRange(); r.selectNodeContents(src); var s = window.getSelection(); s.removeAllRanges(); s.addRange(r); } catch (e) {}
      };
      try { navigator.clipboard.writeText(text).then(done, fallback); } catch (e) { fallback(); }
    });
  });

  var pr = $('#printBtn');
  if (pr) pr.addEventListener('click', function () { window.print(); });
})();

(function () {
  var root = document.documentElement;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var redrawMap = null;

  /* Persistent scientific ambience: antenna radiation, multipath, FSO and analog circuit. */
  (function ambientField() {
    var field = $('#ambientField');
    if (!field || !field.getContext) return;
    var g = field.getContext('2d');
    if (!g) return;
    var w = 0, h = 0, dpr = 1, phase = 0, raf = 0;
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var dark = function () { return root.getAttribute('data-theme') !== 'light'; };
    var colors = function () {
      return dark()
        ? { cyan:'#42d9ec', blue:'#4b9dff', amber:'#ffb648', ink:'rgba(117,190,207,.68)', grid:'rgba(84,177,194,.13)' }
        : { cyan:'#087f96', blue:'#2868b5', amber:'#a96508', ink:'rgba(37,104,119,.58)', grid:'rgba(35,116,133,.16)' };
    };
    function line(x1,y1,x2,y2,color,width,dash) {
      g.beginPath(); g.setLineDash(dash || []); g.strokeStyle=color; g.lineWidth=width || 1;
      g.moveTo(x1,y1); g.lineTo(x2,y2); g.stroke(); g.setLineDash([]);
    }
    function dot(x,y,r,color,glow) {
      g.beginPath(); g.arc(x,y,r,0,Math.PI*2); g.fillStyle=color;
      if (glow) { g.shadowBlur=glow; g.shadowColor=color; }
      g.fill(); g.shadowBlur=0;
    }
    function label(txt,x,y,color) {
      g.font='10px "Space Mono", monospace'; g.fillStyle=color; g.fillText(txt,x,y);
    }
    function antenna(c, t, mobile) {
      var x=w*(mobile?.15:.13), y=h*(mobile?.22:.25), s=Math.min(w,h)*.20;
      g.save(); g.globalAlpha=.62;
      // Mast, driven element and reflector directors.
      line(x,y-s*.55,x,y+s*.55,c.ink,1.5);
      line(x-s*.10,y-s*.55,x+s*.10,y-s*.55,c.ink,1.2);
      for(var k=-2;k<=2;k++) line(x+s*.12,y+k*s*.15,x+s*.34,y+k*s*.15,c.cyan,1.25);
      line(x-s*.12,y-s*.42,x-s*.12,y+s*.42,c.amber,1.3);
      // Expanding radiation wavefronts and animated beam envelope.
      for(var r=0;r<4;r++) {
        var radius=s*(.28+r*.20)+Math.sin(t*1.1-r*.5)*s*.025;
        g.beginPath(); g.arc(x+s*.04,y,radius,-.92,.92);
        g.strokeStyle=r%2?c.blue:c.cyan; g.lineWidth=1.15; g.stroke();
      }
      g.beginPath(); g.moveTo(x+s*.12,y); g.lineTo(x+s*1.10,y-s*.43); g.lineTo(x+s*1.10,y+s*.43); g.closePath();
      g.fillStyle='rgba(66,217,236,.055)'; g.fill();
      var px=x+s*(.20+((t*.20)%1)*.83), py=y+Math.sin(t*2)*s*.24;
      dot(px,py,2.2,c.amber,8);
      label('ARRAY / RADIATION',x-s*.22,y+s*.78,c.ink);
      g.restore();
    }
    function multipath(c,t,mobile) {
      var x=w*(mobile?.78:.79), y=h*(mobile?.24:.25), s=Math.min(w,h)*.17;
      g.save(); g.globalAlpha=.58;
      // TX/RX towers with two reflecting surfaces.
      line(x-s,y+s*.55,x-s,y-s*.35,c.ink,1.4); line(x-s-s*.08,y-s*.35,x-s+s*.08,y-s*.35,c.ink,1.2);
      line(x+s,y+s*.55,x+s,y-s*.35,c.ink,1.4); line(x+s-s*.08,y-s*.35,x+s+s*.08,y-s*.35,c.ink,1.2);
      line(x-s*.25,y-s*.12,x+s*.05,y-s*.48,c.amber,2.2); line(x+s*.05,y-s*.48,x+s*.28,y-s*.12,c.amber,2.2);
      line(x-s*.25,y+s*.28,x+s*.05,y-s*.08,c.blue,2.2); line(x+s*.05,y-s*.08,x+s*.28,y+s*.28,c.blue,2.2);
      var paths=[[[x-s,y],[x-s*.15,y-s*.32],[x+s,y]],[[x-s,y],[x+s*.05,y-s*.48],[x+s,y]],[[x-s,y],[x+s*.05,y-s*.08],[x+s,y]]];
      paths.forEach(function(p,i){
        line(p[0][0],p[0][1],p[1][0],p[1][1],i===1?c.amber:c.cyan,1.15,[3,5]);
        line(p[1][0],p[1][1],p[2][0],p[2][1],i===1?c.amber:c.cyan,1.15,[3,5]);
        var q=(t*(.22+i*.035)+i*.31)%1, ax,ay;
        if(q<.5){var f=q*2;ax=p[0][0]+(p[1][0]-p[0][0])*f;ay=p[0][1]+(p[1][1]-p[0][1])*f;}
        else {var f=(q-.5)*2;ax=p[1][0]+(p[2][0]-p[1][0])*f;ay=p[1][1]+(p[2][1]-p[1][1])*f;}
        dot(ax,ay,2,c.amber,7);
      });
      label('NLOS / MULTIPATH',x-s,y+s*.78,c.ink);
      g.restore();
    }
    function optical(c,t,mobile) {
      var x=w*(mobile?.18:.18), y=h*(mobile?.78:.79), s=Math.min(w,h)*.16;
      g.save(); g.globalAlpha=.63;
      // Laser source, beam cone, atmospheric scatter and receiver.
      g.strokeStyle=c.blue; g.lineWidth=1; g.beginPath(); g.moveTo(x-s*.9,y-s*.18); g.lineTo(x+s*1.55,y-s*.18); g.lineTo(x+s*1.55,y+s*.18); g.lineTo(x-s*.9,y+s*.18); g.closePath(); g.stroke();
      g.fillStyle='rgba(75,157,255,.08)'; g.fill();
      g.fillStyle=c.ink; g.fillRect(x-s,y-s*.27,s*.20,s*.54);
      g.fillStyle=c.amber; g.fillRect(x+s*1.48,y-s*.32,s*.14,s*.64);
      line(x-s*.8,y,x+s*1.5,y,c.cyan,1.5);
      for(var i=0;i<7;i++) {
        var q=(i/7+t*.18)%1, px=x-s*.75+q*s*2.2;
        dot(px,y+Math.sin(t*2+i*1.7)*s*.12,1.5,i%3===0?c.amber:c.cyan,5);
      }
      label('FSO / LASER LINK',x-s,y+s*.65,c.ink);
      g.restore();
    }
    function analog(c,t,mobile) {
      var x=w*(mobile?.77:.78), y=h*(mobile?.78:.78), s=Math.min(w,h)*.15;
      g.save(); g.globalAlpha=.62;
      // Op-amp triangle and feedback loop.
      g.beginPath(); g.moveTo(x-s*.38,y-s*.48); g.lineTo(x-s*.38,y+s*.48); g.lineTo(x+s*.48,y); g.closePath();
      g.strokeStyle=c.cyan; g.lineWidth=1.5; g.stroke();
      label('+',x-s*.29,y+s*.25,c.ink); label('−',x-s*.29,y-s*.17,c.ink);
      line(x-s*.9,y+s*.23,x-s*.38,y+s*.23,c.ink,1.2); line(x+s*.48,y,x+s*.9,y,c.amber,1.5);
      line(x+s*.9,y,x+s*.9,y-s*.70,c.amber,1.2); line(x+s*.9,y-s*.70,x-s*.12,y-s*.70,c.amber,1.2);
      line(x-s*.12,y-s*.70,x-s*.12,y-s*.18,c.amber,1.2);
      // Resistor zig-zag on feedback path.
      g.beginPath(); g.moveTo(x+s*.28,y-s*.70);
      for(var i=0;i<6;i++) g.lineTo(x+s*.28+(i+1)*s*.065,y-s*.70+(i%2? -s*.06:s*.06));
      g.strokeStyle=c.amber; g.stroke();
      // Output waveform.
      var ox=x+s*.93, oy=y+s*.05;
      g.beginPath(); for(var j=0;j<=90;j++){var xx=ox+j*s*.012, yy=oy+Math.sin(j*.19-t*2.2)*s*.16; if(j===0)g.moveTo(xx,yy);else g.lineTo(xx,yy);}
      g.strokeStyle=c.blue; g.lineWidth=1.35; g.stroke();
      dot(x-s*.9,y+s*.23,2,c.cyan,6); dot(x+s*.9,y,2,c.amber,6);
      label('ANALOG / FEEDBACK',x-s*.55,y+s*.78,c.ink);
      g.restore();
    }
    function spectrum(c,t) {
      var x=w*.48,y=h*.16, ww=Math.min(w*.23,250), hh=44;
      g.save(); g.globalAlpha=.48;
      line(x,y+hh,x+ww,y+hh,c.ink,1); line(x,y,x,y+hh,c.ink,1);
      for(var i=0;i<5;i++) line(x+i*ww/4,y,x+i*ww/4,y+hh,c.grid,.8,[2,4]);
      g.beginPath();
      for(var k=0;k<=100;k++){
        var f=k/100, peak=Math.exp(-Math.pow((f-(.47+.025*Math.sin(t*.7)))/.055,2));
        var v=.08+peak*.78+.10*Math.exp(-Math.pow((f-.78)/.035,2));
        var py=y+hh*(1-v); if(k===0)g.moveTo(x+f*ww,py);else g.lineTo(x+f*ww,py);
      }
      g.strokeStyle=c.amber;g.lineWidth=1.4;g.stroke();
      label('SPECTRUM / MHz',x,y-7,c.ink);
      g.restore();
    }
    function paint() {
      var c=colors(); g.clearRect(0,0,w,h);
      // Delicate engineering grid, visible but subordinate to page content.
      g.save(); g.strokeStyle=c.grid; g.lineWidth=1;
      var step=w<650?42:64;
      for(var x=step;x<w;x+=step){g.beginPath();g.moveTo(x,0);g.lineTo(x,h);g.stroke();}
      for(var y=step;y<h;y+=step){g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke();}
      g.restore();
      var mobile=w<650;
      antenna(c,phase,mobile); multipath(c,phase,mobile); optical(c,phase,mobile); analog(c,phase,mobile); spectrum(c,phase);
      // A slow, narrow scan beam adds motion without flashing.
      var sx=(phase*15)%(w+180)-90, grad=g.createLinearGradient(sx-32,0,sx+32,0);
      grad.addColorStop(0,'rgba(66,217,236,0)');grad.addColorStop(.5,dark()?'rgba(66,217,236,.10)':'rgba(8,127,150,.075)');grad.addColorStop(1,'rgba(66,217,236,0)');
      g.fillStyle=grad;g.fillRect(sx-32,0,64,h);
    }
    function resize(){w=Math.max(1,innerWidth);h=Math.max(1,innerHeight);dpr=Math.min(devicePixelRatio||1,1.35);field.width=Math.round(w*dpr);field.height=Math.round(h*dpr);field.style.width=w+'px';field.style.height=h+'px';g.setTransform(dpr,0,0,dpr,0,0);paint();}
    function loop(){if(document.hidden){raf=0;return;}phase+=.018;paint();raf=requestAnimationFrame(loop);}
    function start(){if(!reduce&&!raf&&!document.hidden)raf=requestAnimationFrame(loop);}
    function stop(){if(raf)cancelAnimationFrame(raf);raf=0;}
    addEventListener('resize',resize,{passive:true});
    document.addEventListener('visibilitychange',function(){if(document.hidden)stop();else start();});
    resize(); if(!reduce)start();
  })();

  /* theme toggle */
  var themeBtn = $('#themeBtn');
  if (themeBtn) themeBtn.addEventListener('click', function () {
    var cur = root.getAttribute('data-theme');
    if (!cur) cur = window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    var next = cur === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('theme', next); } catch (e) {}
    if (typeof redrawMap === 'function') redrawMap();
  });

  /* clock, Dhaka time */
  var clock = $('#clock');
  function tick() {
    if (!clock) return;
    try { clock.textContent = new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Dhaka', hour12: false }); }
    catch (e) { clock.textContent = '--:--:--'; }
  }
  tick(); setInterval(tick, 1000);

  /* research map: five pixel scenes drawn on a 192 x 96 canvas */
  var canvas = $('#map');
  var ctx = canvas ? canvas.getContext('2d') : null;
  if (ctx) {
    var W = 192, H = 96, scene = 0, t = 0.8, picked = false, hover = false;
    var C = {};
    var cssVar = function (name, fallback) {
      var v = getComputedStyle(root).getPropertyValue(name).trim();
      return v || fallback;
    };
    var syncPalette = function () {
      var acc = cssVar('--accent', '#4fe0f0');
      var m = /^#?([0-9a-f]{6})$/i.exec(acc);
      var r = m ? parseInt(m[1].slice(0, 2), 16) : 79;
      var g = m ? parseInt(m[1].slice(2, 4), 16) : 224;
      var b = m ? parseInt(m[1].slice(4, 6), 16) : 240;
      C = {
        bg: cssVar('--panel', '#0d1621'),
        acc: acc,
        amb: cssVar('--amber', '#ffb648'),
        fg: cssVar('--fg', '#d8e3ee'),
        mut: cssVar('--muted', '#93a7bb'),
        dim: 'rgba(' + r + ',' + g + ',' + b + ',0.38)',
        grid: 'rgba(' + r + ',' + g + ',' + b + ',0.11)',
        block: cssVar('--panel-hi', '#132033'),
        amber2: cssVar('--panel', '#0d1621')
      };
    };
    var CAPS = [
      'Antennas and metasurfaces: an array of small elements reflects and steers a beam around a blocked path.',
      'Wireless channels: a signal reaches the user by line of sight and by reflections, and the channel model tracks every path.',
      'Free-space optics: a laser beam crosses open air, where turbulence and fog bend and weaken it.',
      'RFIC: the antenna signal passes a low-noise amplifier, then a mixer driven by an oscillator.',
      'Analog IC: an amplifier with feedback turns a small input into a larger, controlled output.'
    ];
    var R = function (x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
    var L = function (x0, y0, x1, y1, c) {
      var dx = x1 - x0, dy = y1 - y0, n = Math.max(Math.abs(dx), Math.abs(dy)) || 1;
      for (var i = 0; i <= n; i++) R(x0 + dx * i / n, y0 + dy * i / n, 1, 1, c);
    };
    var box = function (x, y, w, h, c) { R(x, y, w, 1, c); R(x, y + h - 1, w, 1, c); R(x, y, 1, h, c); R(x + w - 1, y, 1, h, c); };
    var flow = function (pts, n, speed, c, size) {
      var seg = [], tot = 0, i, k;
      for (i = 0; i < pts.length - 1; i++) {
        var d = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]); seg.push(d); tot += d;
      }
      for (k = 0; k < n; k++) {
        var s = (((k / n) + t * speed) % 1) * tot, j = 0;
        while (j < seg.length - 1 && s > seg[j]) { s -= seg[j]; j++; }
        var f = seg[j] ? s / seg[j] : 0;
        R(pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f - 1, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f - 1, size || 2, size || 2, c);
      }
    };
    var scenes = [
      function () { /* antennas and metasurfaces */
        L(18, 22, 18, 50, C.fg); L(18, 22, 12, 14, C.fg); L(18, 22, 24, 14, C.fg); R(14, 50, 9, 2, C.fg);
        R(100, 14, 16, 34, C.block); box(100, 14, 16, 34, C.mut);
        flow([[24, 24], [98, 28]], 6, 0.2, C.dim, 2);
        for (var i = 0; i < 8; i++) R(56 + i * 10, 70, 7, 5, Math.sin(t * 3 + i * 0.8) > 0 ? C.acc : C.mut);
        R(54, 77, 84, 1, C.mut);
        flow([[24, 24], [96, 68]], 8, 0.25, C.amb, 2);
        flow([[96, 68], [164, 32]], 8, 0.25, C.acc, 2);
        box(160, 26, 10, 16, C.fg); R(162, 28, 6, 9, C.acc);
      },
      function () { /* wireless channels */
        R(66, 34, 16, 44, C.block); box(66, 34, 16, 44, C.mut);
        R(114, 46, 18, 34, C.block); box(114, 46, 18, 34, C.mut);
        L(20, 52, 20, 28, C.fg); L(20, 28, 14, 22, C.fg); L(20, 28, 26, 22, C.fg); R(16, 52, 9, 2, C.fg);
        box(160, 28, 10, 14, C.fg); R(162, 30, 6, 8, C.acc);
        box(160, 64, 10, 14, C.fg); R(162, 66, 6, 8, C.amb);
        box(90, 6, 12, 8, C.fg); R(93, 8, 6, 4, C.acc);
        flow([[24, 50], [74, 32], [164, 34]], 10, 0.22, C.acc, 2);
        flow([[24, 52], [123, 44], [164, 70]], 10, 0.2, C.amb, 2);
        flow([[24, 48], [96, 14], [164, 30]], 10, 0.25, C.fg, 2);
        if (Math.sin(t * 4) > 0) { R(73, 31, 3, 3, C.acc); R(122, 43, 3, 3, C.amb); }
      },
      function () { /* free-space optics */
        box(12, 36, 14, 24, C.fg); R(14, 40, 10, 16, C.block); R(26, 44, 3, 8, C.acc);
        box(166, 36, 14, 24, C.fg); R(168, 40, 10, 16, C.block); R(163, 44, 3, 8, C.acc);
        var x, k;
        for (x = 30; x < 163; x++) {
          var amp = 1 + 3 * Math.sin(Math.PI * (x - 30) / 133);
          R(x, 48 + Math.sin(x * 0.16 + t * 4) * amp, 1, 2, C.amb);
        }
        for (k = 0; k < 16; k++) R(32 + ((k * 53 + t * 9) % 130), 26 + ((k * 29) % 44) + Math.sin(t + k) * 2, 2, 2, C.mut);
        flow([[30, 49], [162, 49]], 5, 0.8, C.fg, 2);
      },
      function () { /* RFIC */
        box(60, 14, 76, 68, C.fg);
        for (var p = 0; p < 7; p++) { R(66 + p * 10, 11, 4, 3, C.amb); R(66 + p * 10, 82, 4, 3, C.amb); }
        L(28, 26, 28, 52, C.fg); L(28, 26, 22, 18, C.fg); L(28, 26, 34, 18, C.fg);
        L(28, 50, 70, 50, C.mut); L(86, 50, 97, 50, C.mut); L(111, 50, 170, 50, C.mut);
        for (var i = 0; i < 16; i++) { var h = Math.round(12 * (1 - i / 16)); R(70 + i, 50 - h, 1, 2 * h + 1, C.acc); }
        for (var a = 0; a < 360; a += 12) R(104 + 7 * Math.cos(a * Math.PI / 180), 50 + 7 * Math.sin(a * Math.PI / 180), 1, 1, C.fg);
        L(100, 46, 108, 54, C.fg); L(108, 46, 100, 54, C.fg);
        R(92, 64, 24, 10, C.amber2); box(92, 64, 24, 10, C.amb);
        for (var x = 94; x < 114; x++) R(x, 69 + Math.sin(x * 0.8 - t * 6) * 2, 1, 1, C.amb);
        L(104, 64, 104, 57, C.mut);
        flow([[28, 50], [70, 50], [86, 50], [97, 50], [111, 50], [168, 50]], 10, 0.2, C.acc, 2);
        flow([[104, 64], [104, 57]], 3, 0.5, C.amb, 2);
      },
      function () { /* analog IC */
        var x;
        for (x = 8; x < 64; x++) R(x, 60 + Math.sin(x * 0.25 - t * 3) * 5, 1, 2, C.acc);
        L(64, 61, 80, 61, C.mut);
        L(80, 28, 80, 68, C.acc); L(80, 28, 112, 48, C.acc); L(80, 68, 112, 48, C.acc);
        R(83, 36, 4, 1, C.fg); R(83, 61, 4, 1, C.fg); R(84, 60, 1, 3, C.fg);
        L(112, 48, 122, 48, C.mut); L(122, 48, 122, 20, C.mut); L(122, 20, 72, 20, C.mut); L(72, 20, 72, 36, C.mut); L(72, 36, 80, 36, C.mut);
        R(90, 17, 14, 6, C.amber2); box(90, 17, 14, 6, C.amb);
        for (x = 124; x < 186; x++) R(x, 48 + Math.sin(x * 0.25 - t * 3 - 0.6) * 14, 1, 2, C.amb);
        flow([[112, 48], [122, 48], [122, 20], [72, 20], [72, 36], [80, 36]], 8, 0.2, C.fg, 2);
      }
    ];
    var draw = function () {
      if (!C.bg) syncPalette();
      ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
      for (var gx = 0; gx <= W; gx += 16) R(gx, 0, 1, H, C.grid);
      for (var gy = 0; gy <= H; gy += 16) R(0, gy, W, 1, C.grid);
      scenes[scene]();
    };
    redrawMap = function () { syncPalette(); draw(); };
    var cap = $('#mapCap'), tabs = $$('.tab-btn');
    var setScene = function (i, byUser) {
      scene = i; if (byUser) picked = true;
      tabs.forEach(function (b) { b.setAttribute('aria-pressed', String(parseInt(b.getAttribute('data-scene'), 10) === i)); });
      if (cap) cap.textContent = CAPS[i];
      syncPalette();
      draw();
    };
    canvas.width = W; canvas.height = H;
    tabs.forEach(function (b) { b.addEventListener('click', function () { setScene(parseInt(b.getAttribute('data-scene'), 10), true); }); });
    canvas.addEventListener('pointerenter', function () { hover = true; });
    canvas.addEventListener('pointerleave', function () { hover = false; });
    setScene(0, false);
    if (!reduce) {
      var last = 0;
      (function loop(ts) {
        if (ts - last > 50) { t += 0.05; draw(); last = ts; }
        requestAnimationFrame(loop);
      })(0);
      setInterval(function () { if (!picked && !hover && !document.hidden) setScene((scene + 1) % scenes.length, false); }, 6000);
    }
  }

  /* link bench: wavelength and free-space path loss */
  var f = $('#freq'), d = $('#dist');
  function bench() {
    if (!f || !d) return;
    var fg = parseFloat(f.value), dm = parseFloat(d.value);
    var lam = 299.792458 / fg;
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
                 (!term || (r.getAttribute('data-text') || '').indexOf(term) !== -1);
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

  /* contact form: opens the visitor's email app with the message filled in */
  var form = $('#composeForm');
  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault();
    var to = form.getAttribute('data-to');
    var name = $('#cName').value.trim(), reply = $('#cReply').value.trim();
    var topic = $('#cTopic').value, msg = $('#cMsg').value.trim();
    var subject = '[Portfolio] ' + topic + (name ? ' from ' + name : '');
    var body = msg + '\n\n' + (name || '') + (reply ? ' (' + reply + ')' : '');
    window.location.href = 'mailto:' + to + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
  });

  /* photos: pixel-art conversion for the header mark and optional profile picture */
  $$('img[data-pixel]').forEach(function (img) {
    var n = parseInt(img.getAttribute('data-pixel'), 10) || 24;
    var go = function () {
      try {
        var c = document.createElement('canvas'); c.width = n; c.height = n;
        var x = c.getContext('2d'), w = img.naturalWidth, h = img.naturalHeight, s = Math.min(w, h);
        x.drawImage(img, (w - s) / 2, (h - s) / 2, s, s, 0, 0, n, n);
        c.className = img.className; c.setAttribute('role', 'img'); c.setAttribute('aria-label', img.alt || '');
        img.parentNode.replaceChild(c, img);
      } catch (e) {}
    };
    if (img.complete && img.naturalWidth) go(); else img.addEventListener('load', go);
  });

  /* slideshow */
  var ss = $('#slides');
  if (ss) {
    var figs = $$('.slide', ss), idx = 0, dots = [], hov = false, x0 = null;
    var show = function (i) {
      idx = (i + figs.length) % figs.length;
      figs.forEach(function (f, k) { f.hidden = k !== idx; });
      dots.forEach(function (d, k) { d.setAttribute('aria-current', String(k === idx)); });
    };
    var dotsBox = $('#slDots');
    if (dotsBox && figs.length > 1) {
      figs.forEach(function (f, k) {
        var d = document.createElement('button');
        d.type = 'button'; d.className = 'dot'; d.setAttribute('aria-label', 'Show photo ' + (k + 1));
        d.addEventListener('click', function () { show(k); });
        dotsBox.appendChild(d); dots.push(d);
      });
      $('#slPrev').addEventListener('click', function () { show(idx - 1); });
      $('#slNext').addEventListener('click', function () { show(idx + 1); });
      show(0);
      if (!reduce) setInterval(function () { if (!hov && !document.hidden) show(idx + 1); }, 4500);
      ss.addEventListener('pointerenter', function () { hov = true; });
      ss.addEventListener('pointerleave', function () { hov = false; });
      ss.addEventListener('pointerdown', function (e) { x0 = e.clientX; });
      ss.addEventListener('pointerup', function (e) {
        if (x0 !== null && Math.abs(e.clientX - x0) > 40) show(idx + (e.clientX < x0 ? 1 : -1));
        x0 = null;
      });
      ss.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowRight') show(idx + 1); else if (e.key === 'ArrowLeft') show(idx - 1);
      });
    }
  }

  var pr = $('#printBtn');
  if (pr) pr.addEventListener('click', function () { window.print(); });
})();

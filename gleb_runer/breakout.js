/* Печать не выдержала: табличка «Архив запечатан» стоит 5 секунд, трескается, раздувается, пердит, взрывается —
 * и на её месте открывается вторая часть. Рисует поверх sealed_psx.js в те же ~240 строк.
 * Звуки: breakout_sfx.js (window.GLEB_BO); каких нет — синтез. Сайту вокруг сообщаем postMessage {bh2:'crack'|'boom'|'open'}. */
(function () {
  'use strict';
  var KEY = 'bh2_unlocked_v1', NEXT = '../buddy_horror_2/index.html';
  var T_CRACK = 5, T_GAS = 6.05, T_SUCK = 8.75, T_BOOM = 9.05, T_LOGO = 10.75, T_OUT = 15.2, T_GO = 15.75;
  var cv = null, ctx = null, W = 320, H = 240, src = null, t = 0, last = 0, on = false, done = {}, shards = [], gas = [], fire = [], sparks = [], cracks = [], snap = null, logo = new Image(), told = {};
  logo.src = (window.BHL && BHL.en ? 'bh2_logo_en.png' : 'bh2_logo.png');
  var seed = 7; function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
  function rr(a, b) { return a + (b - a) * rnd(); }
  function cl(v, a, b) { return v < a ? a : v > b ? b : v; }
  function once(k) { if (done[k]) return false; done[k] = 1; return true; }
  function tell(k) { if (told[k]) return; told[k] = 1; try { if (window.parent !== window) window.parent.postMessage({ bh2: k }, '*'); } catch (e) {} }

  /* ---------- звук ---------- */
  var A = null, out = null, bufs = {};
  function audio() {
    if (A) { if (A.state === 'suspended') A.resume().catch(function () {}); return A; }
    var C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
    try {
      A = new C(); var c = A.createDynamicsCompressor(); c.threshold.value = -10; c.ratio.value = 8; c.attack.value = 0.002;
      out = A.createGain(); var v = 0.8; try { var s = parseFloat(localStorage.getItem('gleb_run_volume_v1')); if (s >= 0 && s <= 1) v = s; } catch (e) {}
      out.gain.value = v; out.connect(c); c.connect(A.destination);
      var P = window.GLEB_BO || {}; Object.keys(P).forEach(function (n) { try { var b = atob(P[n]), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); A.decodeAudioData(u.buffer, function (r) { bufs[n] = r; }, function () {}); } catch (e) {} });
      if (A.state === 'suspended') A.resume().catch(function () {});
    } catch (e) { A = null; }
    return A;
  }
  function snd(n, g, rate, when) {
    if (!A || A.state !== 'running') return false; var b = bufs[n]; if (!b) return false;
    var s = A.createBufferSource(), k = A.createGain(); s.buffer = b; s.playbackRate.value = rate || 1; k.gain.value = g == null ? 1 : g; s.connect(k); k.connect(out); s.start(A.currentTime + (when || 0)); return true;
  }
  /* запасной «пердёж»: губы-пружина = пила на низкой частоте, рваная громкость, мокрый шум; кусок в 8 бит */
  function fart(len, f0, f1, g) {
    if (!A || A.state !== 'running') return; var sr = 22050, n = len * sr | 0, b = A.createBuffer(1, n, sr), d = b.getChannelData(0), ph = 0, fl = 0, lp = 0;
    for (var i = 0; i < n; i++) {
      var u = i / n, f = f0 + (f1 - f0) * u + Math.sin(u * 37) * f0 * 0.16 + (Math.random() - 0.5) * f0 * 0.5; ph += f / sr; if (ph >= 1) { ph -= 1; fl = 0.55 + Math.random() * 0.45; }
      var pulse = Math.exp(-ph * 7) * fl, w = (Math.random() * 2 - 1) * pulse * 0.55, x = (pulse * 1.6 - 0.35) * 0.8 + w; lp += (x - lp) * 0.34;
      d[i] = Math.round(cl(lp * Math.min(1, u * 40) * Math.min(1, (1 - u) * 9), -1, 1) * 90) / 90;
    }
    var s = A.createBufferSource(), k = A.createGain(), p = A.createBiquadFilter(); p.type = 'peaking'; p.frequency.value = 420; p.gain.value = 9; p.Q.value = 1.2; s.buffer = b; k.gain.value = g; s.connect(p); p.connect(k); k.connect(out); s.start();
  }
  function puk(i) { if (!snd('fart' + (i + 1), 1)) fart([0.28, 0.2, 1.35][i], [92, 150, 78][i], [70, 210, 128][i], [0.8, 0.6, 0.95][i]); }

  /* ---------- трещины ---------- */
  function mkCracks() {
    var cx = W / 2, cy = H / 2 - 4, R = Math.hypot(W, H) * 0.62; cracks = [];
    function go(x, y, a, len, born, w) {
      var p = [[x, y]], l = 0, z = rnd() < 0.5 ? 1 : -1; while (l < len) { var s = rr(6, 22), q = a + z * rr(0.25, 0.75); z = -z; x += Math.cos(q) * s; y += Math.sin(q) * s; l += s; p.push([x, y]); if (w > 0 && rnd() < 0.16) go(x, y, a + (rnd() < 0.5 ? -1 : 1) * rr(0.4, 0.9), (len - l) * rr(0.35, 0.75), born + l / len, w - 1); }
      cracks.push({ p: p, b: born, w: w });
    }
    for (var i = 0; i < 8; i++) go(cx + rr(-26, 26), cy + rr(-14, 14), i / 8 * 6.283 + rr(-0.2, 0.2), R * rr(0.7, 1), i % 3 * 0.9, 2);
  }
  function drawCracks(k) {   // k 0..3 — сколько ударов уже было
    cracks.forEach(function (c) {
      var m = cl((k - c.b) * 1.3, 0, 1) * (c.p.length - 1); if (m <= 0) return;
      [['rgba(255,240,205,0.34)', 1, 1], ['#040203', 0, 0]].forEach(function (q) {
        ctx.fillStyle = q[0];
        for (var i = 0; i < m; i++) { var a = c.p[i], b = c.p[i + 1], f = Math.min(1, m - i), n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), 1) | 0; for (var s = 0; s <= n * f; s++) { var z = Math.max(1, Math.round((c.w + 1.6) * (1 - (i + s / n) / c.p.length))); ctx.fillRect((a[0] + (b[0] - a[0]) * s / n + q[1]) | 0, (a[1] + (b[1] - a[1]) * s / n + q[2]) | 0, z, z); } }
      });
    });
  }

  /* ---------- осколки: вся картинка режется на треугольники ---------- */
  function mkShards() {
    var nx = Math.max(8, Math.round(W / 24)), ny = Math.max(7, Math.round(H / 24)), P = [], x, y;
    for (y = 0; y <= ny; y++) { P.push([]); for (x = 0; x <= nx; x++) { var e = x === 0 || y === 0 || x === nx || y === ny; P[y].push([x / nx * W + (e ? 0 : rr(-9, 9)), y / ny * H + (e ? 0 : rr(-9, 9))]); } }
    function add(a, b, c) {
      var mx = (a[0] + b[0] + c[0]) / 3, my = (a[1] + b[1] + c[1]) / 3, dx = mx - W / 2, dy = my - H / 2 + 6, d = Math.hypot(dx, dy) + 14, v = rr(150, 330) * (1.25 - Math.min(1, d / W));
      shards.push({ p: [[a[0] - mx, a[1] - my], [b[0] - mx, b[1] - my], [c[0] - mx, c[1] - my]], mx: mx, my: my, x: mx, y: my, z: 1, vx: dx / d * v + rr(-24, 24), vy: dy / d * v - rr(20, 90), vz: rnd() < 0.2 ? rr(1.4, 3.2) : rr(-0.35, 0.7), a: 0, va: rr(-9, 9), f: 0, vf: rr(-13, 13), dl: d / W * 0.1 });
    }
    for (y = 0; y < ny; y++) for (x = 0; x < nx; x++) { var a = P[y][x], b = P[y][x + 1], c = P[y + 1][x], d = P[y + 1][x + 1]; if (rnd() < 0.5) { add(a, b, c); add(b, d, c); } else { add(a, b, d); add(a, d, c); } }
    shards.sort(function (p, q) { return p.vz - q.vz; });
  }
  function drawShards(dt, u) {
    for (var i = 0; i < shards.length; i++) {
      var s = shards[i]; if (u > s.dl) { s.vy += 260 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.a += s.va * dt; s.f += s.vf * dt; }
      if (s.z < 0.12 || s.z > 7 || s.y - 60 * s.z > H || s.x < -90 || s.x > W + 90) continue;
      var c = Math.cos(s.f), sh = Math.abs(c); if (sh < 0.05) continue;
      ctx.save(); ctx.translate(s.x | 0, s.y | 0); ctx.rotate(s.a); ctx.scale(s.z * c, s.z); ctx.beginPath(); ctx.moveTo(s.p[0][0], s.p[0][1]); ctx.lineTo(s.p[1][0], s.p[1][1]); ctx.lineTo(s.p[2][0], s.p[2][1]); ctx.closePath();
      if (c < 0) { ctx.fillStyle = sh > 0.6 ? '#4a3e36' : '#2c2420'; ctx.fill(); } else { ctx.save(); ctx.clip(); ctx.drawImage(snap, -s.mx, -s.my); if (sh < 0.75) { ctx.fillStyle = 'rgba(8,4,4,' + (0.75 - sh).toFixed(2) + ')'; ctx.fillRect(-60, -60, 120, 120); } ctx.restore(); if (sh > 0.93) { ctx.fillStyle = 'rgba(255,240,200,0.35)'; ctx.fill(); } }
      ctx.restore();
    }
  }
  /* ступенчатый кружок с дизером по краю — без сглаживания */
  function blob(x, y, r, col, dither) {
    r = Math.max(1, r | 0); x |= 0; y |= 0; ctx.fillStyle = col;
    for (var j = -r; j <= r; j++) { var w = Math.sqrt(r * r - j * j) | 0; if (!dither) { ctx.fillRect(x - w, y + j, w * 2 + 1, 1); continue; } var q = (w * 0.72) | 0; ctx.fillRect(x - q, y + j, q * 2 + 1, 1); for (var i = q; i <= w; i++) if ((x + i + y + j) & 1) { ctx.fillRect(x + i, y + j, 1, 1); ctx.fillRect(x - i, y + j, 1, 1); } }
  }
  /* клуб дыма: рваный край, три тона со светом сверху-слева, дизер по Байеру */
  var BY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], CL = {};
  function cloud(v, hi, mid, lo, thin) {
    var key = v + hi + mid + lo + thin; if (CL[key]) return CL[key]; var n = 44, c = document.createElement('canvas'); c.width = c.height = n; var g = c.getContext('2d'), h = n / 2, i, x, y, L = [], q = 11 + v * 977;
    function R() { q = (q * 16807) % 2147483647; return q / 2147483647; }
    L.push([h, h, h * 0.56]); for (i = 0; i < 9; i++) { var a = i / 9 * 6.283 + R() * 0.6, d = h * (0.36 + R() * 0.24); L.push([h + Math.cos(a) * d, h + Math.sin(a) * d * 0.9, h * (0.2 + R() * 0.2)]); }
    for (y = 0; y < n; y++) for (x = 0; x < n; x++) {
      var de = 0, li = 0; for (i = 0; i < L.length; i++) { var dx = (x - L[i][0]) / L[i][2], dy = (y - L[i][1]) / L[i][2], e = 1 - dx * dx - dy * dy; if (e > de) { de = e; li = (-dx * 0.55 - dy * 0.8) * 0.5 + 0.5; } }
      var b = (BY[(y & 3) * 4 + (x & 3)] + 0.5) / 16; if (de * thin < b * 0.62) continue; li = li * 0.75 + (1 - y / n) * 0.3 + (b - 0.5) * 0.34; g.fillStyle = li > 0.72 ? hi : li > 0.4 ? mid : lo; g.fillRect(x, y, 1, 1);
    }
    return CL[key] = c;
  }
  function smoke(x, y, r, v, hi, mid, lo, thin) { var z = Math.max(3, r * 2.5 | 0); ctx.drawImage(cloud(v, hi, mid, lo, thin), x - z / 2 | 0, y - z / 2 | 0, z, z); }
  function puff(n, k) { for (var i = 0; i < n; i++) { var c = cracks[(rnd() * cracks.length) | 0].p, p = c[Math.min(c.length - 1, 1 + (rnd() * 6 | 0))], a = Math.atan2(p[1] - H / 2, p[0] - W / 2) + rr(-0.5, 0.5), v = rr(60, 230) * k; gas.push({ x: p[0], y: p[1], vx: Math.cos(a) * v, vy: Math.sin(a) * v - 8, r: rr(1, 3), g: rr(16, 40) * k, t: 0, l: rr(0.45, 1.25), c: rnd() < 0.7 ? 0 : 1, v: rnd() * 5 | 0, b: rnd() < 0.68 }); } if (gas.length > 220) gas.splice(0, gas.length - 220); }
  var GC = [['#d2d080', '#a8aa5a', '#7c8046', '#565a36'], ['#c8b27c', '#a08c5a', '#766844', '#524a34']];
  function drawGas(dt, bk) { for (var i = gas.length - 1; i >= 0; i--) { var g = gas[i]; if (g.b !== bk) continue; g.t += dt; if (g.t > g.l) { gas.splice(i, 1); continue; } g.vx *= 1 - 2.4 * dt; g.vy = g.vy * (1 - 2.4 * dt) - 22 * dt; g.x += g.vx * dt; g.y += g.vy * dt; var u = g.t / g.l; var q = Math.min(2, u * 3 | 0), G = GC[g.c]; smoke(g.x, g.y, g.r + g.g * Math.sqrt(u), g.v, G[Math.max(0, q - 1)], G[q], G[q + 1], u < 0.2 ? 0.75 : u < 0.45 ? 0.52 : u < 0.7 ? 0.36 : 0.22); } }
  var FC = ['#ffffff', '#fff3b0', '#ffc13a', '#ff7a1c', '#d02a10', '#701408', '#2c0e0a', '#140a0a'];
  function boomFire() { for (var i = 0; i < 96; i++) { var a = rnd() * 6.283, v = rr(10, 190); fire.push({ x: W / 2 + Math.cos(a) * 8, y: H / 2 + Math.sin(a) * 6, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.8, r: rr(6, 15), g: rr(10, 34), t: -rr(0, 0.09), l: rr(0.55, 1.35), v: rnd() * 5 | 0 }); } for (i = 0; i < 130; i++) { a = rnd() * 6.283; v = rr(120, 430); sparks.push({ x: W / 2, y: H / 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, l: rr(0.5, 1.9), t: 0 }); } }
  function drawFire(dt) {
    var i, u; for (i = 0; i < fire.length; i++) { var f = fire[i]; f.t += dt; if (f.t < 0 || f.t > f.l) continue; f.vx *= 1 - 2.6 * dt; f.vy = f.vy * (1 - 2.6 * dt) - 26 * dt; f.x += f.vx * dt; f.y += f.vy * dt; u = f.t / f.l; var r = f.r + f.g * Math.sqrt(u), k = Math.min(7, u * 8 | 0); smoke(f.x, f.y, r * 1.05, f.v, FC[Math.max(0, k - 2)], FC[k], FC[Math.min(7, k + 1)], u < 0.6 ? 2 : u < 0.8 ? 0.8 : 0.38); }
    for (i = 0; i < sparks.length; i++) { var s = sparks[i]; s.t += dt; if (s.t > s.l) continue; var ox = s.x, oy = s.y; s.vy += 230 * dt; s.x += s.vx * dt; s.y += s.vy * dt; ctx.fillStyle = FC[Math.min(5, 1 + s.t / s.l * 5 | 0)]; var n = 4; for (u = 0; u < n; u++) ctx.fillRect(ox + (s.x - ox) * u / n | 0, oy + (s.y - oy) * u / n | 0, 1, 1); }
  }
  function tr(s) { return window.BHL ? BHL.T(s) : s; }
  function text(s, sc, col, y, sh, jx) { if (window.GLEB_SEAL) window.GLEB_SEAL.text(ctx, W, s, sc, col, y, sh, jx); }

  /* ---------- табличка: надувается полосами ---------- */
  function bulge(k, wob) {
    var s = Math.min(W, H) / 240, pw = 224 * s | 0, ph = 92 * s | 0, x0 = (W - pw) >> 1, y0 = (H / 2 - 48 * s) | 0, R = ph / 2, i;
    var th = ph * (1 + 0.55 * k), top = y0 + ph / 2 - th / 2;
    ctx.fillStyle = 'rgba(6,3,3,0.55)'; ctx.fillRect(x0 - 10 * k | 0, top + 8 | 0, pw + 20 * k + 8 | 0, th | 0);
    for (i = 0; i < th; i++) { var u = i / th * 2 - 1, v = Math.asin(cl(u, -1, 1)) / 1.5708, sy = y0 + R + (u * (1 - k) + v * k) * (R - 1), w = pw * (1 + 0.24 * k * Math.sqrt(1 - u * u)) + Math.sin(i * 0.33 + t * 46) * wob; ctx.drawImage(src, x0, sy | 0, pw, 1, (W - w) / 2 + Math.sin(i * 0.21 + t * 39) * wob * 0.6 | 0, top + i | 0, w | 0, 2); }
    if (k > 0.2) { ctx.globalAlpha = Math.min(0.5, k * 0.5); ctx.fillStyle = '#fff6d8'; var hy = top + th * 0.2; for (i = 0; i < 5; i++) ctx.fillRect(W / 2 - 46 * s + i * 3 | 0, hy + i | 0, 34 * s | 0, 1); ctx.globalAlpha = 1; }
  }

  /* ---------- за стеной ---------- */
  function behind(u) {   // u — секунд после взрыва
    ctx.fillStyle = '#050304'; ctx.fillRect(0, 0, W, H);
    var k = cl(u / 0.8, 0, 1), i, cx = W / 2, cy = H * 0.52, pul = 0.86 + 0.14 * Math.sin(u * 5.2);
    var col = ['#120607', '#1f090a', '#340c0c', '#54100e']; for (i = 0; i < 4; i++) blob(cx, cy, (150 - i * 33) * k * pul * Math.min(W, H) / 240, col[i], true);
    for (i = 0; i < 9; i++) { var sd = i & 1 ? 1 : -1, n = (i >> 1), d = 1 / (1 + n * 0.62), x = cx + sd * (W * 0.62) * d, hh = H * 0.98 * d, ww = 46 * d; ctx.fillStyle = ['#0b0708', '#100809', '#170a0a', '#1f0c0c', '#280e0d'][n]; ctx.fillRect(x - ww / 2 | 0, cy - hh * 0.55 | 0, ww | 0, hh | 0); for (var q = 0; q < 11; q++) if (((q * 7 + i * 13 + (t * 6 | 0)) % 5) < 2) { ctx.fillStyle = q % 4 ? '#8a1610' : '#e0a030'; ctx.fillRect(x - ww * 0.3 | 0, cy - hh * 0.5 + q * hh * 0.085 | 0, Math.max(1, 3 * d | 0), Math.max(1, 2 * d | 0)); } }
  }
  function drawLogo(u) {
    if (!logo.complete || !logo.naturalWidth) return; var lw = Math.min(W - 16, logo.naturalWidth), lh = lw * logo.naturalHeight / logo.naturalWidth, x = (W - lw) / 2, y = H * 0.44 - lh / 2, k = logo.naturalHeight / lh, i;
    var e = cl(u / 0.16, 0, 1), z = 1 + (1 - e) * (1 - e) * 5, amp = u > 0.16 ? Math.max(0, 1 - (u - 0.16) / 0.5) : 0;
    if (u < 0.16) { ctx.globalAlpha = e; ctx.drawImage(logo, W / 2 - lw * z / 2, H * 0.44 - lh * z / 2, lw * z, lh * z); ctx.globalAlpha = 1; return; }
    for (i = 0; i < lh; i += 4) { var o = amp && Math.random() < 0.5 ? (Math.random() - 0.5) * 34 * amp : (Math.random() < 0.004 ? 5 : 0); if (amp > 0.05) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.6; ctx.drawImage(logo, 0, i * k, logo.naturalWidth, 4 * k, x + o - 7 * amp | 0, y + i | 0, lw, 4); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; } ctx.drawImage(logo, 0, i * k, logo.naturalWidth, 4 * k, x + o | 0, y + i | 0, lw, 4); }
  }

  function slices(n, a) { for (var i = 0; i < n; i++) { var y = Math.random() * H | 0, h = 2 + Math.random() * 16 | 0; ctx.drawImage(cv, 0, y, W, h, (Math.random() - 0.5) * a | 0, y, W, h); } }

  function frame(now) {
    requestAnimationFrame(frame); if (!on) return;
    var dt = Math.min(0.05, (now - last) / 1000); last = now; if (document.hidden || dt <= 0) return; t += dt;
    if (cv.width !== src.width || cv.height !== src.height) { if (t < T_BOOM) { cv.width = W = src.width; cv.height = H = src.height; ctx.imageSmoothingEnabled = false; seed = 7; mkCracks(); } }
    if (t < T_CRACK) { if (t > 0.2) audio(); if (t > T_CRACK - 0.35 && once('hush')) { if (window.GLEB_SEAL_HUSH) window.GLEB_SEAL_HUSH(); } return; }
    cv.style.display = 'block'; ctx.setTransform(1, 0, 0, 1, 0, 0);
    var hits = [T_CRACK, T_CRACK + 0.38, T_CRACK + 0.7], hn = 0, sk = 0, i; for (i = 0; i < 3; i++) if (t >= hits[i]) { hn = i + cl((t - hits[i]) / 0.13, 0, 1); sk = Math.max(sk, (1 - cl((t - hits[i]) / 0.26, 0, 1)) * (4 + i * 3)); if (once('h' + i)) { snd('crack' + (i + 1), 1) || snd('crack1', 1, 1.2 - i * 0.2); if (!i) tell('crack'); } }
    if (t < T_BOOM) {
      var g = cl((t - T_GAS) / (T_SUCK - T_GAS), 0, 1), fa = [T_GAS, T_GAS + 0.62, T_GAS + 1.25], wob = 0, sw = 0;
      if (t >= fa[0] && once('f0')) puk(0); if (t >= fa[1] && once('f1')) puk(1); if (t >= fa[2] && once('f2')) { puk(2); snd('steam', 0.5); }
      if (t >= fa[0] && t < fa[0] + 0.28) { puff(8, 0.8); wob = 2.4; } else if (t >= fa[1] && t < fa[1] + 0.2) { puff(6, 0.6); wob = 1.6; } else if (t >= fa[2] && t < T_SUCK) { var l = (t - fa[2]) / (T_SUCK - fa[2]); puff(5 + 5 * l | 0, 0.8 + l); wob = 2 + 6 * l; }
      sw = t < fa[0] ? 0 : t < fa[1] ? 0.16 : t < fa[2] ? 0.3 : 0.3 + 0.7 * Math.pow(cl((t - fa[2]) / (T_SUCK - fa[2]), 0, 1), 1.6); sk = Math.max(sk, wob * 0.7);
      ctx.drawImage(src, 0, 0); drawGas(dt, true); if (sw > 0) bulge(sw, wob); drawCracks(hn); drawGas(dt, false);
      var line = t < T_GAS ? (t < T_CRACK + 0.4 ? 'ПЕЧАТЬ ПОВРЕЖДЕНА' : 'НЕ ТРОГАЙТЕ ЭКРАН') : t < fa[1] ? 'ПАРДОН' : t < fa[2] ? 'ЭТО ВЕНТИЛЯЦИЯ' : 'ДАВЛЕНИЕ ' + (100 + 47 * cl((t - fa[2]) / (T_SUCK - fa[2] - 0.15), 0, 1) | 0) + '%', s0 = Math.min(W, H) / 240;
      ctx.fillStyle = '#160605'; ctx.fillRect(W / 2 - 84 * s0 | 0, H / 2 + 54 * s0 | 0, 168 * s0 | 0, 17 * s0 | 0); text(line, Math.max(1, Math.round(s0)), (t * 9 | 0) & 1 ? '#ff5230' : '#ffd23a', H / 2 + 63 * s0, '#100b08');
      if (t >= T_SUCK) { var q = (t - T_SUCK) / (T_BOOM - T_SUCK), z = 1 - 0.16 * q * q; if (once('suck')) snd('suck', 0.9); var tmp = grab(); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.drawImage(tmp, W * (1 - z) / 2, H * (1 - z) / 2, W * z, H * z); ctx.fillStyle = 'rgba(0,0,0,' + (0.6 * q).toFixed(2) + ')'; ctx.fillRect(0, 0, W, H); }
      if (sk > 0.3) { tmp = grab(); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.drawImage(tmp, (Math.random() - 0.5) * 2 * sk | 0, (Math.random() - 0.5) * 2 * sk | 0); }
      if (hn > 0 && t < T_GAS && sk > 2) slices(3, 26);
      for (i = 0; i < 3; i++) if (t >= hits[i] && t < hits[i] + 0.034) { ctx.fillStyle = 'rgba(255,250,235,0.75)'; ctx.fillRect(0, 0, W, H); }
      return;
    }
    if (once('boom')) {
      ctx.drawImage(src, 0, 0); bulge(1, 0); drawCracks(3); snap = document.createElement('canvas'); snap.width = W; snap.height = H; snap.getContext('2d').drawImage(cv, 0, 0); mkShards(); boomFire(); gas = [];
      snd('boom1', 1); snd('boom2', 0.8, 0.8, 0.03); snd('debris', 0.8, 1, 0.12); snd('fartboom', 0.9) || fart(0.7, 60, 34, 1); tell('boom');
      try { localStorage.setItem(KEY, '1'); } catch (e) {}
    }
    var u = t - T_BOOM, slow = u > 0.22 && u < 0.95 ? 0.24 : 1, sdt = dt * slow;
    behind(u); if (u < 3) { drawFire(sdt); drawShards(sdt, u); }
    if (u < 0.5) { ctx.strokeStyle = u < 0.2 ? '#fff6d0' : '#ff9a3a'; ctx.lineWidth = Math.max(1, 7 * (1 - u * 2)); ctx.beginPath(); ctx.ellipse(W / 2, H / 2, u * W * 1.5, u * W, 0, 0, 7); ctx.stroke(); }
    if (t >= T_LOGO) {
      var v = t - T_LOGO; if (v >= 0.14 && once('logo')) { snd('logo', 1); snd('slam', 1); }
      drawLogo(v); var bs = Math.max(1, Math.round(Math.min(W, H) / 240)), m = tr('КЛИЕНТ СНОВА ОТВЕЧАЕТ'), m2 = tr('ПОЕЗД ДАЛЬШЕ ИДЁТ');
      if (v > 1.1) text(m.slice(0, (v - 1.1) * 24 | 0), bs, '#e8dcc0', H * 0.44 + 92 * bs * Math.min(1, W / 346), '#1a0504'); if (v > 2.3) text(m2.slice(0, (v - 2.3) * 24 | 0), bs, '#ff4a30', H * 0.44 + 108 * bs * Math.min(1, W / 346), '#1a0504');
      if (v > 0.14 && v < 0.45) sk = 9 * (0.45 - v) / 0.31;
    }
    if (u < 0.7) sk = Math.max(sk, 13 * (1 - u / 0.7)); if (sk > 0.4) { tmp = grab(); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.drawImage(tmp, (Math.random() - 0.5) * 2 * sk | 0, (Math.random() - 0.5) * 2 * sk | 0); }
    if (u < 0.3) { ctx.fillStyle = 'rgba(255,248,228,' + (u < 0.07 ? 1 : (0.3 - u) / 0.23 * 0.8).toFixed(2) + ')'; ctx.fillRect(0, 0, W, H); }
    if (t > T_OUT) { if (once('out')) snd('glitch', 0.8); slices(9, 90); if (t > T_OUT + 0.3) { ctx.fillStyle = '#000'; var c = cl((t - T_OUT - 0.3) / 0.2, 0, 1) * H / 2; ctx.fillRect(0, 0, W, c); ctx.fillRect(0, H - c, W, c); } }
    if (t > T_GO && once('go')) { on = false; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); tell('open'); location.replace(NEXT); }
  }
  var gb = null; function grab() { if (!gb) gb = document.createElement('canvas'); if (gb.width !== W || gb.height !== H) { gb.width = W; gb.height = H; } var c = gb.getContext('2d'); c.imageSmoothingEnabled = false; c.drawImage(cv, 0, 0); return gb; }
  function begin() {
    if (cv || !document.body.classList.contains('game-sealed')) return; src = document.querySelector('.broken-psx'); if (!src) { setTimeout(begin, 60); return; }
    cv = document.createElement('canvas'); cv.className = 'broken-psx broken-out'; cv.style.display = 'none'; src.parentNode.insertBefore(cv, src.nextSibling);
    W = cv.width = src.width; H = cv.height = src.height; ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false; mkCracks(); on = true; last = performance.now(); requestAnimationFrame(frame);
    ['pointerdown', 'keydown'].forEach(function (e) { addEventListener(e, audio, true); }); audio();
  }
  window.GLEB_BREAK = { begin: begin, at: function (v) { t = v; }, t: function () { return t; } };
  function look() { if (document.body && document.body.classList.contains('game-sealed')) begin(); }
  look(); document.addEventListener('DOMContentLoaded', look); try { new MutationObserver(look).observe(document.body, { attributes: true, attributeFilter: ['class'] }); } catch (e) {}
})();

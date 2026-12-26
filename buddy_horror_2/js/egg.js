// Очень редкая пасхалка: одно из восьми видео (assets/egg/1..8.webm, звук уже с биткрашем) во весь экран — при запуске игры или на гейм овере. После него игра идёт дальше.
// Подключается раньше игры, чтобы во время показа первым перехватывать клавиши и мышь. Точки запуска — tools/night7/src/n7x_egg.js. Проверка из консоли: eggNow() или eggNow(3).
(function () {
  'use strict';
  var N = 8, CH_START = 1 / 60, CH_OVER = 1 / 70, REST = 40 * 60e3, H = 240;   // шансы; после показа 40 минут не повторяется; H — высота картинки в пикселях
  var on = null, KEY = 'bh2_egg', st = {}; try { st = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
  function keep() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }
  function pick() {   // мешок: пока не показаны все восемь, повторов нет
    if (!Array.isArray(st.bag) || !st.bag.length) { st.bag = []; for (var i = 1; i <= N; i++) st.bag.push(i); }
    return st.bag[Math.random() * st.bag.length | 0];
  }
  function load(n) { var v = document.createElement('video'); v.preload = 'auto'; v.playsInline = true; v.src = 'assets/egg/' + n + '.webm'; v.eggN = n; try { v.load(); } catch (e) {} return v; }
  function roll(kind) { if (on || Date.now() - (st.at || 0) < REST || Math.random() >= (kind === 'start' ? CH_START : CH_OVER)) return null; return load(pick()); }
  function mk(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function bayer() {   // узор 4x4: сдвигает цвет перед огрублением до 15 бит — получается дизеринг PS1
    var B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], c = mk(4, 4), x = c.getContext('2d'); for (var i = 0; i < 16; i++) { var v = B[i] / 2 | 0; x.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'; x.fillRect(i & 3, i >> 2, 1, 1); } return c;
  }
  function play(v, vol, done) {   // vol() — громкость из настроек, читается каждый кадр
    if (on) return void done();
    var cv = mk(16, 16), x = cv.getContext('2d'), a = null, ax, bk = null, bx, by = bayer(), ns = mk(160, 90), nx = ns.getContext('2d'), im = nx.createImageData(160, 90), last = performance.now(), ct = -1, stuck = 0, outT = -1, k = 0;
    cv.id = 'eggCv'; cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:9400;background:#000;image-rendering:pixelated;cursor:none'; document.body.appendChild(cv);
    function size() { var W = Math.max(160, Math.min(720, Math.round(H * innerWidth / Math.max(1, innerHeight)))); if (innerWidth < 2 || a && a.width === W) return; cv.width = W; cv.height = H; a = mk(W, H); ax = a.getContext('2d'); bk = mk(Math.round(W / 6), H / 6); bx = bk.getContext('2d'); x.imageSmoothingEnabled = false; }
    size();
    var me = on = { v: v, end: function () { if (outT < 0) outT = 0; } };
    function finish() {
      if (on !== me) return; on = null; removeEventListener('resize', size); document.removeEventListener('visibilitychange', vis); try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {}
      if (cv.parentNode) cv.parentNode.removeChild(cv); done();
    }
    function vis() { if (document.hidden) v.pause(); else { last = performance.now(); var p = v.play(); if (p && p.catch) p.catch(function () {}); } }   // свернули — видео ждёт
    function noise(al) { var d = im.data; for (var i = 0; i < d.length; i += 4) { d[i] = d[i + 1] = d[i + 2] = Math.random() * 255; d[i + 3] = 255; } nx.putImageData(im, 0, 0); x.globalAlpha = al; x.drawImage(ns, 0, 0, cv.width, H); x.globalAlpha = 1; }
    function draw(t) {
      var W = cv.width, vw = v.videoWidth, vh = v.videoHeight, y; if (v.readyState < 2 || !vw) { x.fillStyle = '#000'; x.fillRect(0, 0, W, H); noise(0.05); return; }
      var fit = Math.min(W / vw, H / vh), cov = Math.max(W / vw, H / vh), s = Math.min(cov, fit * 1.12), w = Math.round(vw * s), h = Math.round(vh * s); if (cov / fit <= 1.2) { w = W; h = H; }   // почти та же ширина — растянуть под экран игры целиком, без обрезки (внизу бывают надписи); узкие — края чуть подрезаны, а бока заняты его же тёмным отражением
      ax.imageSmoothingEnabled = true;
      if (w < W - 1 || h < H - 1) { bx.drawImage(v, (bk.width - vw * cov / 6) / 2, (bk.height - vh * cov / 6) / 2, vw * cov / 6, vh * cov / 6); ax.imageSmoothingEnabled = false; ax.drawImage(bk, 0, 0, W, H); ax.fillStyle = 'rgba(0,0,0,0.66)'; ax.fillRect(0, 0, W, H); ax.imageSmoothingEnabled = true; }
      ax.drawImage(v, (W - w) >> 1, (H - h) >> 1, w, h);
      ax.globalCompositeOperation = 'lighter'; ax.fillStyle = ax.createPattern(by, 'repeat'); ax.fillRect(0, 0, W, H); ax.globalCompositeOperation = 'source-over';
      x.filter = 'url(#ps1ui)'; x.drawImage(a, 0, 0); x.filter = 'none';   // 15-битный цвет — тот же фильтр, что у интерфейса
      if (Math.random() < 0.02) { y = Math.random() * (H - 12) | 0; x.drawImage(a, 0, y, W, 8, Math.random() < 0.5 ? -4 : 4, y, W, 8); }   // редкий сдвиг строк
      noise(0.035); x.fillStyle = 'rgba(0,0,0,0.16)'; for (y = 0; y < H; y += 2) x.fillRect(0, y, W, 1);
      y = (t * 0.03) % (H + 40) - 20 | 0; x.fillStyle = 'rgba(255,255,255,0.03)'; x.fillRect(0, y, W, 14);
      var g = x.createRadialGradient(W / 2, H * 0.47, H * 0.45, W / 2, H * 0.5, W * 0.62); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.5)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    }
    function frame(t) {
      if (on !== me) return; requestAnimationFrame(frame); var n = performance.now(), dt = Math.min(100, n - last); last = n;
      try { v.volume = Math.max(0, Math.min(1, vol())); } catch (e) {}
      if (v.currentTime !== ct) { ct = v.currentTime; stuck = 0; } else if (!document.hidden) stuck += dt;   // файла нет или видео застряло — игру не держим
      if (outT < 0 && (v.ended || v.error || stuck > 5000)) outT = 0;
      if (outT >= 0) { outT += dt; if (outT > 260) return finish(); x.fillStyle = '#000'; x.fillRect(0, 0, cv.width, H); noise(0.5 * (1 - outT / 260)); return; }
      if (t - k < 40) return; k = t;   // 24 кадра в секунду, как у самих видео
      draw(t); if (ct < 0.22) noise(0.7);   // включается со щелчком помех
    }
    addEventListener('resize', size); document.addEventListener('visibilitychange', vis);
    try { v.volume = Math.max(0, Math.min(1, vol())); v.currentTime = 0; } catch (e) {}
    var p = v.play(); if (p && p.then) p.then(function () { st.at = Date.now(); st.bag = (st.bag || []).filter(function (q) { return q !== v.eggN; }); keep(); }, function () { if (!document.hidden) finish(); });
    frame(performance.now());
  }
  function eat(e) { if (!on) return; if (e.type === 'keydown' && e.code === 'Escape' && !e.repeat) on.end(); e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); }   // Esc — пропустить
  ['keydown', 'keyup', 'keypress', 'mousedown', 'mouseup', 'click', 'dblclick', 'mousemove', 'pointerdown', 'pointerup', 'pointermove', 'wheel', 'contextmenu', 'touchstart', 'touchend'].forEach(function (n) { addEventListener(n, eat, { capture: true, passive: false }); });
  window.BH_EGG = { roll: roll, load: load, pick: pick, play: play, on: function () { return !!on; }, dbg: function () { return on && { t: on.v.currentTime, dur: on.v.duration, vol: on.v.volume, n: on.v.eggN, paused: on.v.paused }; }, first: roll('start') };   // бросок на запуск — сразу: видео успевает загрузиться вместе с игрой
})();

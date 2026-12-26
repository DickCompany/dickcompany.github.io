/* ===== СТАРТОВЫЙ ЛОАДЕР (логотип студии) =====================================================================
   Показывается ТОЛЬКО при запуске игры (загрузка страницы), один раз. Состоит из двух частей:
   1) АНИМАЦИЯ ЛОГОТИПА (~2.6 с, без полоски): чёрный экран -> по центру логотипа прорезается горизонтальный луч -> в момент удара звука (HIT) раскрывается
      по вертикали, как включение ЭЛТ, с пересветом, RGB-расщеплением и дёрганьем строк -> по камню проходит косой блик с искрами -> логотип «дышит» в стальном свечении.
      Всё ступенчатое, пиксельное, в духе PS1 (без плавных градиентов).
   2) ЗАГРУЗКА: когда анимация закончилась, ступенчато появляется PS1-полоска, и игра реально грузится с нуля. Скрипты в index.html больше не стоят
      блоком — их подгружает этот файл по очереди: three.js -> assets/sounds.js (на http — с реальным прогрессом по байтам) -> js/game.js -> декодирование и
      обработка звуков -> 3D-сцена -> компиляция шейдеров -> меню. Полоска = сумма реально сделанного (веса этапов — STEPS ниже). Не быстрее MAX_RATE.
      Дошло до 100% — резкая склейка на меню (без фейдов), и в этот же кадр у игры включается звук меню (game.js: window.__bhBoot.release()).
   ЗВУК ЛОГОТИПА: tools/sounds_src/ui/logo_sting.ogg (ключ logoSting в tools/sounds.json, промпт там же; генерация tools/generate_logo_sounds.sh/.bat).
   pack_sounds.py кладёт его в assets/logo_sound.js (window.BH_LOGO_SND) — маленький файл, который читается ДО игры. Нет файла — играет процедурный звук (proc ниже).
   Момент удара HIT берётся из самого звука (самый громкий всплеск), поэтому анимация подстраивается под любой сгенерированный файл.
   ВАЖНО: браузеры не дают играть звук до первого клика / клавиши. Страница пробует сама; если запрещено — звук логотипа сыграет, только если игрок нажмёт что-то
   в первые ~1.5 секунды, иначе пропустится (позже он уже не в такт).
   Логотип: PNG 176x167 (15-битные цвета), встроен в base64, поэтому работает и с file://. Заменить: сделай PNG тем же размером и подставь в LOGO_B64. */
(function () {
  'use strict';
  var HIT_DEFAULT = 0.95;        // секунда звука, на которую приходится удар (раскрытие логотипа), если звука-файла нет
  var SPLIT_T = 1.9;             // сколько секунд после удара затухает RGB-расщепление (плавно)
  var ANIM_TAIL = 2.1;           // сколько длится анимация после удара (раскрытие, блик, «дыхание»), потом появляется полоска
  var HOLD_MS = 350;             // пауза на 100% перед склейкой на меню
  var MAX_RATE = 1.1;            // полоска не быстрее (доля в секунду), чтобы быстрая загрузка не мелькала
  var FAILSAFE_MS = 60000;
  var STEPS_W = { three: 0.04, sounds: 0.22, game: 0.04, decode: 0.38, scene: 0.10, shaders: 0.12, menu: 0.10 };   // вес этапов в полоске (сумма 1)
  var LOGO_B64 = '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';
  var cv = document.getElementById('splashCv'); if (!cv) return;
  var ctx = cv.getContext('2d'), H = 360, W = 640;
  var logo = new Image(), logoOk = false; logo.onload = function () { logoOk = true; prep(); }; logo.src = 'data:image/png;base64,' + LOGO_B64;
  var S = { clock: -1, ready: false, barT: -1, last: 0, shown: 0, target: 0, holdAt: -1, raf: 0, started: false, done: false, hit: HIT_DEFAULT, t0: performance.now(), gate: false };

  // ---- заготовки логотипа: силуэт (для пересвета), три цветовых канала (для RGB-расщепления), холст для блика ----
  var lw = 176, lh = 167, lg, sil, chan = [], gcv, gctx, glowCv = null, glowW = 0;   // lg — логотип с прозрачным фоном
  function mk(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function prep() {
    lw = logo.width || 176; lh = logo.height || 167;
    // у PNG фон непрозрачный чёрный: делаем его прозрачным по яркости (почти чёрное -> прозрачно, тёмно-серая кромка -> полупрозрачно), иначе виден чёрный квадрат поверх свечения
    lg = mk(lw, lh); var kx = lg.getContext('2d'); kx.drawImage(logo, 0, 0); var im = kx.getImageData(0, 0, lw, lh), d = im.data, i, m;
    for (i = 0; i < d.length; i += 4) { m = Math.max(d[i], d[i + 1], d[i + 2]); d[i + 3] = m < 9 ? 0 : m > 26 ? 255 : Math.round((m - 9) / 17 * 255); }
    kx.putImageData(im, 0, 0);
    sil = mk(lw, lh); var x = sil.getContext('2d'); x.drawImage(lg, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#fff'; x.fillRect(0, 0, lw, lh);
    ['#ff0000', '#00ff00', '#0000ff'].forEach(function (col, i) {
      var c = mk(lw, lh), g = c.getContext('2d'); g.drawImage(lg, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = col; g.fillRect(0, 0, lw, lh);
      g.globalCompositeOperation = 'destination-in'; g.drawImage(lg, 0, 0); chan[i] = c;
    });
    gcv = mk(lw, lh); gctx = gcv.getContext('2d');
  }

  // ---- цифры и % — тот же 5x7 пиксельный шрифт, что в HUD игры (копия, чтобы лоадер не зависел от game.js) ----
  var FONT = { '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'], '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'], '2': ['01110', '10001', '00001', '00010', '00100', '01000', '11111'], '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'], '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'], '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'], '6': ['00110', '01000', '10000', '11110', '10001', '10001', '01110'], '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'], '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'], '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'], '%': ['11001', '11010', '00010', '00100', '01000', '01011', '10011'] };
  FONT.P = ['11110', '10001', '10001', '11110', '10000', '10000', '10000']; FONT.R = ['11110', '10001', '10001', '11110', '10100', '10010', '10001']; FONT.E = ['11111', '10000', '10000', '11110', '10000', '10000', '11111'];
  FONT.S = ['01111', '10000', '10000', '01110', '00001', '00001', '11110']; FONT.A = ['01110', '10001', '10001', '11111', '10001', '10001', '10001']; FONT.N = ['10001', '11001', '10101', '10011', '10001', '10001', '10001'];
  FONT.Y = ['10001', '10001', '01010', '00100', '00100', '00100', '00100']; FONT.K = ['10001', '10010', '10100', '11000', '10100', '10010', '10001'];   // буквы для экрана «PRESS ANY KEY»
  function text(str, x, y, sc, col) {   // тень на 1 пиксель вправо-вниз, как у bmpText
    for (var pass = 0; pass < 2; pass++) {
      ctx.fillStyle = pass === 0 ? '#000' : col; var off = pass === 0 ? sc : 0;
      for (var i = 0; i < str.length; i++) { var g = FONT[str.charAt(i)]; if (!g) continue;
        for (var r = 0; r < 7; r++) for (var q = 0; q < 5; q++) if (g[r].charAt(q) === '1') ctx.fillRect(x + i * 6 * sc + q * sc + off, y + r * sc + off, sc, sc); }
    }
  }
  function tw(str, sc) { return str.length * 6 * sc - sc; }
  function size() {
    if (innerWidth < 2 || innerHeight < 2) return;   // свёрнуто
    var a = innerWidth / Math.max(1, innerHeight);
    W = Math.max(480, Math.min(900, Math.round(H * a)));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    ctx.imageSmoothingEnabled = false; glowW = 0;
  }
  addEventListener('resize', size); size();

  // ---- звук ----------------------------------------------------------------------------------------------------------------------------------------
  var A = { ctx: null, buf: null, played: false, out: null };
  function b64ToBuf(t) { var bin = atob(t), n = bin.length, u = new Uint8Array(n); for (var i = 0; i < n; i++) u[i] = bin.charCodeAt(i); return u.buffer; }
  function vol() {   // громкость из настроек игры (ОБЩАЯ x ЗВУКИ), если игрок уже что-то крутил
    var m = 1, s = 1; try { var v = JSON.parse(localStorage.getItem('bh2_vol') || 'null'); if (v) { if (typeof v.master === 'number') m = v.master; if (typeof v.sfx === 'number') s = v.sfx; } } catch (e) {}
    return 0.8 * m * s;
  }
  function findHit(b) {   // первое место, где огибающая доходит до 60% максимума = «удар»
    var n = b.length, sr = b.sampleRate, win = Math.max(1, Math.round(sr * 0.01)), ch = b.numberOfChannels, env = [], i, c, k, s, d, mx = 0;
    for (i = 0; i + win <= n; i += win) { s = 0; for (c = 0; c < ch; c++) { d = b.getChannelData(c); for (k = i; k < i + win; k++) s += d[k] * d[k]; } s = Math.sqrt(s / (win * ch)); env.push(s); if (s > mx) mx = s; }
    if (mx < 0.001) return HIT_DEFAULT;
    for (i = 0; i < env.length; i++) if (env[i] >= mx * 0.6) return Math.max(0.45, Math.min(1.8, i * win / sr));
    return HIT_DEFAULT;
  }
  // ---- тот же «окрас», что у всех звуков игры (game.js: sndFx + ps1ReverbIR): биткраш 9 бит / 14 кГц + срез верха 6.5 кГц, потом тёмный PS1-реверб ----
  var FX = { bits: 9, rate: 14000, lp: 6500 }, SEND = 0.3, REV_OUT = 0.9;   // SEND — доля в реверб (категория «impact» в игре)
  function fxLowpass(d, sr, fc) {
    var w = 2 * Math.PI * fc / sr, cs = Math.cos(w), al = Math.sin(w) / 1.414, a0 = 1 + al, b0 = (1 - cs) / 2 / a0, b1 = (1 - cs) / a0, b2 = b0, a1 = -2 * cs / a0, a2 = (1 - al) / a0;
    var x1 = 0, x2 = 0, y1 = 0, y2 = 0, i, x, y; for (i = 0; i < d.length; i++) { x = d[i]; y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; d[i] = y; }
  }
  function crush(b) {
    var sr = b.sampleRate, ch = b.numberOfChannels, len = b.length, nb = A.ctx.createBuffer(ch, len, sr), lv = Math.pow(2, FX.bits - 1), step = sr / FX.rate, c, i, d, o, ph, hold, pk = 0;
    for (c = 0; c < ch; c++) {
      d = b.getChannelData(c); o = nb.getChannelData(c); ph = 0; hold = 0;
      for (i = 0; i < len; i++) { ph -= 1; if (ph <= 0) { hold = Math.round(d[i] * lv) / lv; ph += step; } o[i] = hold; }
      fxLowpass(o, sr, FX.lp); for (i = 0; i < len; i++) { var a = o[i] < 0 ? -o[i] : o[i]; if (a > pk) pk = a; }
    }
    if (pk > 0.001) { var k = 0.9 / pk; for (c = 0; c < ch; c++) { o = nb.getChannelData(c); for (i = 0; i < len; i++) o[i] *= k; } }   // уровень файла выравниваем по пику
    return nb;
  }
  function ps1IR(ctx) {   // копия ps1ReverbIR из game.js: короткий тёмный реверб с 16-кГц ступеньками
    var sr = ctx.sampleRate, len = Math.floor(sr * 1.3), ir = ctx.createBuffer(2, len, sr), hold = Math.max(1, Math.round(sr / 16000)), seed = 12345;
    function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 * 2 - 1; }
    var early = [[0.019, 0.9], [0.027, 0.7], [0.041, 0.6], [0.058, 0.5], [0.074, 0.4]];
    for (var c = 0; c < 2; c++) {
      var d = ir.getChannelData(c), lpS = 0, held = 0, pre = Math.floor(sr * 0.016), i, e;
      for (i = pre; i < len; i++) { var env = Math.exp(-((i - pre) / sr) * 5.2); lpS += (rnd() * env - lpS) * 0.3; if ((i % hold) === 0) held = Math.round(lpS * 90) / 90; d[i] = held; }
      for (e = 0; e < early.length; e++) { var pp = Math.floor(sr * (early[e][0] + c * 0.0037)); if (pp < len) d[pp] += (c ? -1 : 1) * early[e][1] * 0.25; }
    }
    return ir;
  }
  function audioInit(go) {
    var fin = false; function end() { if (!fin) { fin = true; go(); } }
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) { end(); return; }
    try { A.ctx = new AC(); } catch (e) { end(); return; }
    if (!window.BH_LOGO_SND) {   // файла нет — процедурный звук рендерится заранее в буфер и проходит тот же биткраш + реверб (момент удара — HIT_DEFAULT)
      try {
        var sr0 = A.ctx.sampleRate, oc = new OfflineAudioContext(2, Math.floor(sr0 * 3.8), sr0), og = oc.createGain(); og.connect(oc.destination); setTimeout(end, 1500);
        proc(oc, og, 0); var rp = oc.startRendering(); rp.then(function (b) { try { A.buf = crush(b); } catch (e4) {} end(); }, function () { end(); });
      } catch (e5) { end(); }
      return;
    }
    setTimeout(end, 700);
    try {
      var p = A.ctx.decodeAudioData(b64ToBuf(window.BH_LOGO_SND), function (b) { S.hit = findHit(b); try { A.buf = crush(b); } catch (e3) { A.buf = b; } end(); }, function () { end(); });
      if (p && p.catch) p.catch(function () {});
    } catch (e2) { end(); }
  }
  // процедурный звук логотипа (запас, пока нет logo_sting.ogg): нарастающий шорох + гул, в момент HIT — глухой удар камня и металлический звон, потом тонкий блеск
  function proc(c, out, skip) {
    var T0 = c.currentTime + 0.03 - skip, hit = S.hit, sr = c.sampleRate;
    function at(t) { return T0 + t; }
    var nb = c.createBuffer(1, sr * 2, sr), nd = nb.getChannelData(0), i; for (i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    var rv = c.createConvolver(), ir = c.createBuffer(2, Math.floor(sr * 1.6), sr), q, d, e;
    for (q = 0; q < 2; q++) { d = ir.getChannelData(q); for (i = 0; i < d.length; i++) { e = Math.exp(-i / sr * 3.2); d[i] = (Math.random() * 2 - 1) * e * 0.5; } }
    rv.buffer = ir; var wet = c.createGain(); wet.gain.value = 0.12; rv.connect(wet); wet.connect(out);
    function bus(g) { g.connect(out); var s = c.createGain(); s.gain.value = 0.5; g.connect(s); s.connect(rv); }
    function env(g, pts) { g.gain.setValueAtTime(0.0001, at(0)); pts.forEach(function (p) { g.gain.linearRampToValueAtTime(p[1], at(p[0])); }); }
    if (skip < hit) {   // шорох, нарастающий до удара
      var ns = c.createBufferSource(), bp = c.createBiquadFilter(), g1 = c.createGain(); ns.buffer = nb; ns.loop = true; bp.type = 'bandpass'; bp.Q.value = 1.2;
      bp.frequency.setValueAtTime(160, at(0.1)); bp.frequency.exponentialRampToValueAtTime(2600, at(hit)); env(g1, [[0.1, 0.0001], [hit - 0.02, 0.2], [hit, 0.0001]]);
      ns.connect(bp); bp.connect(g1); bus(g1); ns.start(at(0.1)); ns.stop(at(hit + 0.02));
      var dr = c.createOscillator(), g2 = c.createGain(); dr.type = 'sawtooth'; dr.frequency.setValueAtTime(48, at(0.1)); dr.frequency.exponentialRampToValueAtTime(90, at(hit));
      var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; env(g2, [[0.1, 0.0001], [hit - 0.02, 0.22], [hit, 0.0001]]); dr.connect(lp); lp.connect(g2); bus(g2); dr.start(at(0.1)); dr.stop(at(hit + 0.02));
    }
    if (skip <= hit + 0.2) {   // удар
      var sub = c.createOscillator(), gs = c.createGain(); sub.type = 'sine'; sub.frequency.setValueAtTime(125, at(hit)); sub.frequency.exponentialRampToValueAtTime(36, at(hit + 0.7));
      gs.gain.setValueAtTime(0.0001, at(hit - 0.001)); gs.gain.linearRampToValueAtTime(0.95, at(hit + 0.004)); gs.gain.exponentialRampToValueAtTime(0.0001, at(hit + 1.0)); sub.connect(gs); bus(gs); sub.start(at(hit)); sub.stop(at(hit + 1.05));
      var nz = c.createBufferSource(), lp2 = c.createBiquadFilter(), gn = c.createGain(); nz.buffer = nb; lp2.type = 'lowpass'; lp2.frequency.setValueAtTime(3200, at(hit)); lp2.frequency.exponentialRampToValueAtTime(300, at(hit + 0.3));
      gn.gain.setValueAtTime(0.0001, at(hit - 0.001)); gn.gain.linearRampToValueAtTime(0.7, at(hit + 0.003)); gn.gain.exponentialRampToValueAtTime(0.0001, at(hit + 0.35)); nz.connect(lp2); lp2.connect(gn); bus(gn); nz.start(at(hit)); nz.stop(at(hit + 0.4));
      [[196, 0.16], [311, 0.12], [523, 0.09], [797, 0.07], [1241, 0.04]].forEach(function (pt) {   // неровный «каменно-металлический» звон
        var o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = pt[0] * (1 + (Math.random() - 0.5) * 0.01);
        g.gain.setValueAtTime(0.0001, at(hit - 0.001)); g.gain.linearRampToValueAtTime(pt[1], at(hit + 0.004)); g.gain.exponentialRampToValueAtTime(0.0001, at(hit + 1.7)); o.connect(g); bus(g); o.start(at(hit)); o.stop(at(hit + 1.75));
      });
    }
    [[0.95, 3520], [1.1, 4186], [1.28, 5274]].forEach(function (pt) {   // блеск при проходе блика
      var tt = hit + pt[0]; if (tt - 0.02 < skip) return;
      var o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = pt[1];
      g.gain.setValueAtTime(0.0001, at(tt)); g.gain.linearRampToValueAtTime(0.05, at(tt + 0.006)); g.gain.exponentialRampToValueAtTime(0.0001, at(tt + 0.55)); o.connect(g); bus(g); o.start(at(tt)); o.stop(at(tt + 0.6));
    });
  }
  function elapsed() { return S.clock < 0 ? 0 : (performance.now() - S.clock) / 1000; }
  function playSting(skip) {
    var c = A.ctx; if (!c || A.played || c.state !== 'running' || skip > 1.5) return;
    A.played = true;
    var out = c.createGain(); out.gain.value = vol(); out.connect(c.destination);
    try {
      if (A.buf) {
        var s = c.createBufferSource(), snd = c.createGain(), hp = c.createBiquadFilter(), cv = c.createConvolver(), ro = c.createGain();
        s.buffer = A.buf; snd.gain.value = SEND; hp.type = 'highpass'; hp.frequency.value = 180; cv.buffer = ps1IR(c); ro.gain.value = REV_OUT;
        s.connect(out); s.connect(snd); snd.connect(hp); hp.connect(cv); cv.connect(ro); ro.connect(out);
        s.start(0, Math.min(skip, A.buf.duration - 0.05));
      } else proc(c, out, skip);   // запас, если не получился рендер
    } catch (e) {}
  }
  function soundGo() {   // вызывается в момент старта часов анимации
    var c = A.ctx; if (!c) return;
    function tryPlay() { playSting(elapsed()); }
    if (c.state === 'running') { tryPlay(); return; }
    try { var p = c.resume(); if (p && p.then) p.then(tryPlay, function () {}); } catch (e) {}
  }
  function gesture() { var c = A.ctx; if (c && c.state !== 'running') { try { var p = c.resume(); if (p && p.then) p.then(function () { playSting(elapsed()); }, function () {}); } catch (e) {} } }
  ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) { addEventListener(ev, gesture, true); });

  // ---- рисование ----
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function ease(x) { x = clamp(x, 0, 1); return 1 - Math.pow(1 - x, 3); }
  function qz(x, n) { return Math.floor(x * n) / n; }
  function hash(n) { var x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  var BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function glow() {   // стальное свечение за логотипом: полуразмерный холст, 6 ступеней яркости + дизеринг Байера на границах (как свечения в игре)
    if (glowCv && glowW === W) return glowCv;
    var w = W >> 1, h = H >> 1, c = mk(w, h), g = c.getContext('2d'), im = g.createImageData(w, h), d = im.data, x, y, cx = w / 2, cy = (58 + lh / 2) / 2, rx = 118, ry = 96, v, l, o;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      v = Math.sqrt(Math.pow((x - cx) / rx, 2) + Math.pow((y - cy) / ry, 2)); v = v >= 1 ? 0 : Math.pow(1 - v, 1.7);
      l = Math.floor(v * 6 + BAYER[(y & 3) * 4 + (x & 3)] / 16) / 6; if (l > 1) l = 1; o = (y * w + x) * 4;
      d[o] = 96; d[o + 1] = 112; d[o + 2] = 138; d[o + 3] = Math.round(l * 255);
    }
    g.putImageData(im, 0, 0); glowW = W; return (glowCv = c);
  }
  var BAR_W = 296, BAR_H = 10, SEG = 6, GAP = 2;
  function bar(bx, by, frac) {   // PS1-полоска: утопленная фаска + сегменты-«кирпичики» серебристого цвета
    ctx.fillStyle = '#6e6e72'; ctx.fillRect(bx - 2, by - 2, BAR_W + 4, 2); ctx.fillRect(bx - 2, by - 2, 2, BAR_H + 4);   // свет сверху-слева
    ctx.fillStyle = '#1a1a1c'; ctx.fillRect(bx - 2, by + BAR_H, BAR_W + 4, 2); ctx.fillRect(bx + BAR_W, by - 2, 2, BAR_H + 4);   // тень снизу-справа
    ctx.fillStyle = '#060606'; ctx.fillRect(bx, by, BAR_W, BAR_H);
    var n = Math.floor((BAR_W - 2) / (SEG + GAP)), on = Math.round(n * frac), i, x;
    for (i = 0; i < on; i++) {
      x = bx + 2 + i * (SEG + GAP);
      ctx.fillStyle = '#d8d8dc'; ctx.fillRect(x, by + 2, SEG, 2);   // блик
      ctx.fillStyle = '#9a9aa0'; ctx.fillRect(x, by + 4, SEG, 2);
      ctx.fillStyle = '#5c5c62'; ctx.fillRect(x, by + 6, SEG, 2);   // тень
    }
  }
  // логотип с эффектами появления: u — секунд после удара. Дёрганье строк и RGB-расщепление затухают, пересвет гаснет ступенями
  function logoFx(lx, ly, u) {
    var amp = u < 0.7 ? Math.round(9 * Math.pow(1 - u / 0.7, 2)) : 0, sp = u < SPLIT_T ? 10 * Math.pow(1 - u / SPLIT_T, 1.5) : 0, split = Math.round(sp), k = clamp(sp, 0, 1), fr = Math.floor(u * 20), y, dx, i, sh = 4;
    for (y = 0; y < lh; y += sh) {
      dx = amp && hash(fr * 31 + y) < 0.45 ? Math.round((hash(fr * 17 + y * 3) - 0.5) * 2 * amp) : 0;
      if (sp > 0) {   // хвост (sp < 1): обычный логотип и RGB-каналы плавно перетекают друг в друга по альфе, без скачка
        if (k < 1) { ctx.globalAlpha = 1 - k; ctx.drawImage(lg, 0, y, lw, sh, lx + dx, ly + y, lw, sh); }
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = k;
        for (i = 0; i < 3; i++) ctx.drawImage(chan[i], 0, y, lw, sh, lx + dx + (i - 1) * split, ly + y, lw, sh);
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      } else ctx.drawImage(lg, 0, y, lw, sh, lx + dx, ly + y, lw, sh);
    }
    var ov = qz(Math.max(0, 1 - u / 0.55), 5) * 0.85;   // пересвет: белый силуэт поверх, гаснет за 0.55 с
    if (ov > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = ov; ctx.drawImage(sil, lx, ly); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  }
  function draw(now) {
    var t = S.clock < 0 ? -1 : (now - S.clock) / 1000, hit = S.hit, lx = (W - lw) >> 1, ly = 58, cx = W >> 1, cy = ly + (lh >> 1), u = t - hit, i;
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    if (!logoOk || t < 0) return;
    // свечение: набирается ступенями к удару, на ударе вспыхивает и оседает, потом тихо дышит
    var ga = qz(clamp((t - 0.15) / (hit + 0.5), 0, 1), 6) * 0.5, pulse = u > 0 ? Math.max(0, 1 - u / 0.7) * 0.55 : 0, breath = u > 1.2 ? 0.07 * Math.sin((u - 1.2) * 2.2) : 0;
    ctx.globalAlpha = clamp(qz(ga + pulse + breath, 24), 0, 1); ctx.imageSmoothingEnabled = false; ctx.drawImage(glow(), 0, 0, W, H); ctx.globalAlpha = 1;
    // луч: растёт из центра логотипа по горизонтали, перед ударом сжимается в яркую точку света
    var b0 = 0.2, bw;
    if (t >= b0 && u < 0.6) {
      bw = Math.round(lw * 1.7 * ease((t - b0) / Math.max(0.2, hit - b0 - 0.08)) / 4) * 4;
      var ba = u < 0 ? 1 : qz(Math.max(0, 1 - u / 0.5), 4), fl = (Math.floor(t * 30) % 3 === 0) ? 0.8 : 1;
      ctx.globalAlpha = ba * fl; ctx.fillStyle = '#e8eef8'; ctx.fillRect(cx - (bw >> 1), cy - 1, bw, 2);
      ctx.globalAlpha = ba * 0.28; ctx.fillStyle = '#9fb4d8'; ctx.fillRect(cx - (bw >> 1) - 8, cy - 3, bw + 16, 2); ctx.fillRect(cx - (bw >> 1) - 8, cy + 1, bw + 16, 2);
      ctx.globalAlpha = ba * 0.5; ctx.fillStyle = '#fff'; ctx.fillRect(cx - 6, cy - 2, 12, 4); ctx.globalAlpha = 1;
    }
    if (u >= 0) {   // раскрытие по вертикали, блоками по 6 пикселей
      var p = clamp(u / 0.6, 0, 1), hh = Math.max(2, Math.round(lh * ease(p) / 6) * 6), top = cy - (hh >> 1);
      ctx.save(); ctx.beginPath(); ctx.rect(0, top, W, hh); ctx.clip(); logoFx(lx, ly, u); ctx.restore();
      if (p < 1) { ctx.globalAlpha = qz(1 - p, 4); ctx.fillStyle = '#f2f6ff'; ctx.fillRect(lx - 10, top - 1, lw + 20, 2); ctx.fillRect(lx - 10, top + hh - 1, lw + 20, 2); ctx.globalAlpha = 1; }
      if (u < 0.14) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = u < 0.07 ? 0.18 : 0.08; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }   // вспышка на удар
    }
    // косой блик по камню + искры
    var g0 = hit + 0.95, g1 = g0 + 0.62;
    if (t >= g0 && t <= g1 && gctx) {
      var gp = (t - g0) / (g1 - g0), gx = Math.round((-34 + (lw + 90) * (gp * gp * (3 - 2 * gp))) / 4) * 4;
      gctx.globalCompositeOperation = 'source-over'; gctx.clearRect(0, 0, lw, lh); gctx.drawImage(lg, 0, 0);
      gctx.globalCompositeOperation = 'source-in'; gctx.save(); gctx.transform(1, 0, -0.42, 1, 0.42 * lh * 0.5, 0);
      var gr = gctx.createLinearGradient(gx - 20, 0, gx + 20, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.65, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      gctx.fillStyle = gr; gctx.fillRect(gx - 40, 0, 80, lh); gctx.restore(); gctx.globalCompositeOperation = 'source-over';
      ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(gcv, lx, ly); ctx.globalCompositeOperation = 'source-over';
      var fr2 = Math.floor(t * 24);
      for (i = 0; i < 9; i++) {   // искры: вспыхивают на пару кадров рядом с лучом блика и взлетают
        var h1 = hash(i * 13.7 + Math.floor((t - g0) * 12)), sx = lx + gx + (hash(i + fr2 * 0.1) - 0.5) * 36 + (h1 - 0.5) * 8, sy = ly + hash(i * 7.3 + 2) * lh - ((fr2 + i * 3) % 6) * 2;
        if (hash(i * 3.1 + fr2) < 0.55 && sx > lx && sx < lx + lw) { ctx.globalAlpha = 0.5 + hash(i + fr2) * 0.5; ctx.fillStyle = '#eaf2ff'; ctx.fillRect(Math.round(sx), Math.round(sy), hash(i * 5 + fr2) < 0.3 ? 2 : 1, hash(i * 5 + fr2) < 0.3 ? 2 : 1); }
      }
      ctx.globalAlpha = 1;
    }
    // после раскрытия — редкий PS1-сбой: пара строк съезжает на пиксель-два
    if (u > 1.6) { var ph = u % 2.3; if (ph > 2.1 && ph < 2.17) { var sy2 = 20 + Math.floor((u * 977) % (lh - 40)); ctx.drawImage(lg, 0, sy2, lw, 6, lx + ((u * 31) % 2 < 1 ? -3 : 3), ly + sy2, lw, 6); } }
    // строки развёртки
    ctx.fillStyle = 'rgba(0,0,0,0.15)'; for (var y = 0; y < H; y += 2) ctx.fillRect(0, y, W, 1);
    // полоска: появляется только когда анимация кончилась, ступенчато
    if (S.barT >= 0) {
      var by = 262, bx = (W - BAR_W) >> 1; ctx.globalAlpha = qz(clamp((now - S.barT) / 380, 0, 1), 4);
      bar(bx, by, S.shown); var pt = Math.round(S.shown * 100) + '%'; text(pt, (W - tw(pt, 1)) >> 1, by + 18, 1, '#8c8c92'); ctx.globalAlpha = 1;
    }
  }

  function drawGate(now) {
    ctx.globalAlpha = 1; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    if (((now / 500) | 0) % 2 === 0) { var m = 'PRESS ANY KEY'; text(m, (W - tw(m, 2)) >> 1, 170, 2, '#8c8c92'); }
  }
  // ---- загрузка ------------------------------------------------------------------------------------------------------------------------------------
  var pref = null;   // фоновая закачка assets/sounds.js на http(s) во время анимации: байты копятся в памяти, выполняются позже (на file:// не нужна — файл читается мгновенно)
  var PARTS = window.BH_SND_PARTS || null;
  function sndTags(done) { var l = PARTS || [['assets/sounds.js']]; (function n(i, e) { if (e || i >= l.length) done(e || null); else inject(l[i][0], null, function (x) { n(i + 1, x); }); })(0, null); }   // запасной путь: обычными тегами
  function prefetch() {
    if (!/^https?:$/.test(location.protocol) || !window.fetch) return;
    pref = { chunks: [], got: 0, len: 0, done: false, err: false };
    try {
      // в сборке для сайта звуки порезаны на части (window.BH_SND_PARTS = [[файл, размер], ...]) — качаем их друг за другом, выполняем вместе
      var list = PARTS || [['assets/sounds.js', 0]]; list.forEach(function (q) { pref.len += q[1]; });
      (function next(i) {
        if (i >= list.length) { pref.done = true; return; }
        fetch(list[i][0]).then(function (r) {
          if (!r.ok || !r.body || !r.body.getReader) throw 0;
          if (!PARTS) pref.len = +r.headers.get('content-length') || 0; var rd = r.body.getReader();
          (function pump() { rd.read().then(function (d) { if (d.done) { next(i + 1); return; } pref.chunks.push(d.value); pref.got += d.value.length; pump(); }).catch(function () { pref.err = true; }); })();
        }).catch(function () { pref.err = true; });
      })(0);
    } catch (e) { pref = null; }
  }
  function inject(url, fallback, cb) {
    var s = document.createElement('script'); s.src = url; s.async = false;
    s.onload = function () { cb(null); };
    s.onerror = function () { if (fallback) inject(fallback, null, cb); else cb(new Error(_L('не загрузился ') + url)); };
    document.body.appendChild(s);
  }
  // Окно могут свернуть посреди загрузки: у него нет кадров, таймеры редкие, а время идёт. Поэтому: шаг не ждёт кадра вечно, ожидания считают только «живое» время, а 3D собирается, когда окно видно.
  function vis() { return !document.hidden && innerWidth > 1 && innerHeight > 1; }
  function onFrame(cb) { var d = false; function go() { if (d) return; d = true; setTimeout(cb, 20); } requestAnimationFrame(go); setTimeout(go, 300); }
  function whenVis(cb) { if (vis()) cb(); else setTimeout(function () { whenVis(cb); }, 120); }
  function patient(limit) { var last = performance.now(), sum = 0, v0; return function (v) { var n = performance.now(); if (vis()) sum += Math.min(200, n - last); last = n; if (v !== v0) { v0 = v; sum = 0; } return sum > limit; }; }   // истекло ли limit мс без изменений v
  var steps = [
    { id: 'three', run: function (done, prog) {
      if (window.THREE) { done(); return; }
      // сначала локальная копия (js/three.min.js, r128) — игра работает и без интернета; нет файла — CDN
      inject('js/three.min.js', 'https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js', function (err) { if (err && !window.THREE) inject('https://unpkg.com/three@0.128.0/build/three.min.js', null, done); else done(err); });
    } },
    { id: 'sounds', run: function (done, prog) {
      if (window.BH_SOUNDS) { done(); return; }
      if (!pref || pref.err) { sndTags(done); return; }
      (function wait() {   // качается с самого начала анимации; полоска показывает реальные байты, потом выполнение файла
        if (!pref.done && !pref.err) { prog(0.85 * (pref.len ? Math.min(1, pref.got / pref.len) : 1 - Math.exp(-pref.got / 8e6))); setTimeout(wait, 40); return; }
        if (pref.err) { sndTags(done); return; }
        prog(0.85);
        var url = URL.createObjectURL(new Blob(pref.chunks, { type: 'text/javascript' })); pref.chunks = null;
        inject(url, null, function (e) { URL.revokeObjectURL(url); done(e); });
      })();
    } },
    { id: 'game', run: function (done) { inject('js/game.js', null, done); } },
    { id: 'decode', run: function (done, prog) {   // игра сама декодирует и «окрашивает» (биткраш) ~300 звуков: ждём по-настоящему
      var B = window.__bhBoot; if (!B) { done(); return; }
      B.startSounds(); var late = patient(45000);
      (function poll() {
        var s = B.sounds(); prog(s.total ? 1 - s.pending / s.total : 0);
        if ((s.started && s.pending <= 0) || late(s.pending)) { done(); return; }
        setTimeout(poll, 40);
      })();
    } },
    { id: 'scene', run: function (done) { try { window.__bhBoot && __bhBoot.scene(); } catch (e) { console.error(e); } done(); } },
    { id: 'shaders', run: function (done) { try { window.__bhBoot && __bhBoot.shaders(); } catch (e) { console.error(e); } done(); } },
    { id: 'menu', run: function (done, prog) {   // меню стартует под лоадером (звука у него пока нет), прогоняем несколько кадров, чтобы первый кадр был сразу готов
      var B = window.__bhBoot; if (!B) { done(); return; }
      try { B.menu(); } catch (e) { console.error(e); } var late = patient(2500);
      (function poll() { var m = B.menuT(); prog(Math.min(1, m / 0.3)); if (m >= 0.3 || late(0)) { done(); return; } setTimeout(poll, 30); })();
    } }
  ];
  function failLoad(err) { S.failed = true; console.error(err); alert(_L('Ошибка загрузки: ') + (err && err.message ? err.message : err)); }
  function runStep(i, base) {
    if (S.failed) return;
    if (i >= steps.length) { S.ok = true; S.target = 1; return; }
    var st = steps[i], w = STEPS_W[st.id] || 0, gfx = /^(scene|shaders|menu)$/.test(st.id);
    onFrame(function () { (gfx ? whenVis : function (f) { f(); })(function () {   // отдаём кадр на отрисовку, прежде чем блокировать поток тяжёлой работой
      st.run(function (err) { if (err) { failLoad(err); return; } S.target = base + w; runStep(i + 1, base + w); }, function (f) { S.target = base + w * clamp(f, 0, 1); });
    }); });
  }
  function finish() {   // резкая склейка: логотип исчезает мгновенно, в этот же кадр у игры включается звук меню
    S.done = true; cancelAnimationFrame(S.raf); removeEventListener('resize', size); removeEventListener('keydown', block, true); removeEventListener('keyup', block, true);
    ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) { removeEventListener(ev, gesture, true); });
    if (cv.parentNode) cv.parentNode.removeChild(cv);
    window.__splash = { on: false, step: function () {} };
    try { window.__bhBoot && __bhBoot.release(); } catch (e) { console.error(e); }
    if (A.ctx) setTimeout(function () { try { A.ctx.close(); } catch (e) {} }, 6000);   // даём звуку логотипа дозвучать
  }
  function loop(now) {
    S.raf = requestAnimationFrame(loop);
    if (S.clock < 0) { if (S.ready && !S.gate) { S.clock = now; soundGo(); } else if (S.gate) drawGate(now); else draw(now); return; }
    var t = (now - S.clock) / 1000, dt = Math.min(0.1, Math.max(0, (now - S.last) / 1000)); S.last = now;
    if (!S.started && t >= S.hit + ANIM_TAIL) { S.started = true; S.barT = now; runStep(0, 0); }   // анимация кончилась -> появляется полоска и идёт загрузка с нуля
    if (S.started) {
      if (S.shown < S.target) { S.shown += Math.min((S.target - S.shown) * 0.2, MAX_RATE * dt); if (S.target - S.shown < 0.002) S.shown = S.target; }
      if (S.target >= 1 && S.shown >= 0.999) { if (S.holdAt < 0) S.holdAt = now; if (now - S.holdAt >= HOLD_MS) { draw(now); finish(); return; } }
      if (S.target !== S.tg0) { S.tg0 = S.target; S.idle = 0; } else if (!S.ok) S.idle = (S.idle || 0) + dt;   // сторож: минута ВИДИМОГО окна без единого шага (свёрнутое время не в счёт)
      if (S.idle * 1000 > FAILSAFE_MS && !S.failed && !S.ok) { if (window.__bhBoot) { S.ok = true; S.target = 1; } else failLoad(new Error(_L('загрузка остановилась, обнови страницу'))); }
    }
    draw(now);
  }
  function block(e) { e.stopImmediatePropagation(); e.preventDefault(); }   // пока идёт лоадер, клавиши не доходят до меню под ним
  addEventListener('keydown', block, true); addEventListener('keyup', block, true);
  window.__splash = { on: true, step: function () {}, state: S, audio: A };
  prefetch();
  audioInit(function () {
    // браузер не разрешил звук без жеста (контекст «suspended») -> перед логотипом короткий экран PRESS ANY KEY: после нажатия звук логотипа и музыка меню идут сами
    var c = A.ctx; if (c && c.state !== 'running') { S.gate = true; try { c.resume().then(function () { S.gate = false; S.ready = true; }, function () {}); } catch (e) {}}
    S.ready = true;
  });   // часы анимации стартуют, когда звук разобран (по нему определяется момент удара) — не дольше 0.7 с
  S.raf = requestAnimationFrame(loop);
})();
